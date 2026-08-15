<?php
require_once 'config.php';

$userId = requireAuth();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        if (isset($_GET['conversation_id'])) {
            getMessages($pdo, $_GET['conversation_id'], $userId);
        } elseif (isset($_GET['user_id'])) {
            getConversation($pdo, $userId, $_GET['user_id']);
        }
        break;
        
    case 'POST':
        sendMessage($pdo, $userId);
        break;
        
    case 'PUT':
        markAsRead($pdo, $userId);
        break;
        
    default:
        jsonResponse(['error' => 'Método não permitido'], 405);
}

function getConversation($pdo, $user1Id, $user2Id) {
    // Buscar ou criar conversa
    $stmt = $pdo->prepare("
        SELECT * FROM conversations 
        WHERE (user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?)
    ");
    $stmt->execute([$user1Id, $user2Id, $user2Id, $user1Id]);
    $conversation = $stmt->fetch();
    
    if (!$conversation) {
        $stmt = $pdo->prepare("INSERT INTO conversations (user1_id, user2_id) VALUES (?, ?)");
        $stmt->execute([$user1Id, $user2Id]);
        $conversation = [
            'id' => $pdo->lastInsertId(),
            'user1_id' => $user1Id,
            'user2_id' => $user2Id
        ];
    }
    
    // Buscar mensagens
    $stmt = $pdo->prepare("
        SELECT m.*, u.name as sender_name, u.avatar as sender_avatar
        FROM messages m
        JOIN users u ON m.sender_id = u.id
        WHERE m.conversation_id = ?
        ORDER BY m.created_at ASC
    ");
    $stmt->execute([$conversation['id']]);
    $messages = $stmt->fetchAll();
    
    // Marcar como entregue
    $pdo->prepare("UPDATE messages SET is_delivered = 1 WHERE conversation_id = ? AND sender_id = ? AND is_delivered = 0")
        ->execute([$conversation['id'], $user2Id]);
    
    jsonResponse([
        'conversation_id' => $conversation['id'],
        'messages' => $messages
    ]);
}

function getMessages($pdo, $conversationId, $userId) {
    // Verificar se usuário faz parte da conversa
    $stmt = $pdo->prepare("SELECT * FROM conversations WHERE id = ? AND (user1_id = ? OR user2_id = ?)");
    $stmt->execute([$conversationId, $userId, $userId]);
    if (!$stmt->fetch()) {
        jsonResponse(['error' => 'Acesso negado'], 403);
    }
    
    $stmt = $pdo->prepare("
        SELECT m.*, u.name as sender_name, u.avatar as sender_avatar
        FROM messages m
        JOIN users u ON m.sender_id = u.id
        WHERE m.conversation_id = ?
        ORDER BY m.created_at ASC
    ");
    $stmt->execute([$conversationId]);
    $messages = $stmt->fetchAll();
    
    jsonResponse($messages);
}

function sendMessage($pdo, $senderId) {
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (!isset($input['receiver_id']) || !isset($input['content'])) {
        jsonResponse(['error' => 'Dados incompletos'], 400);
    }
    
    $receiverId = intval($input['receiver_id']);
    $content = $input['content'];
    $messageType = isset($input['message_type']) ? $input['message_type'] : 'text';
    $fileUrl = isset($input['file_url']) ? $input['file_url'] : null;
    $fileName = isset($input['file_name']) ? $input['file_name'] : null;
    
    // Buscar ou criar conversa
    $stmt = $pdo->prepare("
        SELECT id FROM conversations 
        WHERE (user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?)
    ");
    $stmt->execute([$senderId, $receiverId, $receiverId, $senderId]);
    $conversation = $stmt->fetch();
    
    if (!$conversation) {
        $stmt = $pdo->prepare("INSERT INTO conversations (user1_id, user2_id) VALUES (?, ?)");
        $stmt->execute([$senderId, $receiverId]);
        $conversationId = $pdo->lastInsertId();
    } else {
        $conversationId = $conversation['id'];
    }
    
    // Inserir mensagem
    $stmt = $pdo->prepare("
        INSERT INTO messages (conversation_id, sender_id, receiver_id, content, message_type, file_url, file_name)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ");
    $stmt->execute([$conversationId, $senderId, $receiverId, $content, $messageType, $fileUrl, $fileName]);
    $messageId = $pdo->lastInsertId();
    
    // Buscar mensagem criada
    $stmt = $pdo->prepare("
        SELECT m.*, u.name as sender_name, u.avatar as sender_avatar
        FROM messages m
        JOIN users u ON m.sender_id = u.id
        WHERE m.id = ?
    ");
    $stmt->execute([$messageId]);
    $message = $stmt->fetch();
    
    jsonResponse([
        'success' => true,
        'message' => $message
    ]);
}

function markAsRead($pdo, $userId) {
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (isset($input['message_ids']) && is_array($input['message_ids'])) {
        $placeholders = implode(',', array_fill(0, count($input['message_ids']), '?'));
        $stmt = $pdo->prepare("UPDATE messages SET is_read = 1 WHERE id IN ($placeholders) AND receiver_id = ?");
        $params = array_merge($input['message_ids'], [$userId]);
        $stmt->execute($params);
    } elseif (isset($input['sender_id'])) {
        $pdo->prepare("UPDATE messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ? AND is_read = 0")
            ->execute([$input['sender_id'], $userId]);
    }
    
    jsonResponse(['success' => true]);
}
?>
