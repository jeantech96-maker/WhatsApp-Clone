<?php
require_once 'config.php';

$userId = requireAuth();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        if (isset($_GET['id'])) {
            getUser($pdo, $_GET['id'], $userId);
        } elseif (isset($_GET['search'])) {
            searchUsers($pdo, $_GET['search'], $userId);
        } elseif (isset($_GET['contacts'])) {
            getContacts($pdo, $userId);
        } else {
            getAllUsers($pdo, $userId);
        }
        break;
        
    case 'PUT':
        updateUser($pdo, $userId);
        break;
        
    case 'POST':
        if (isset($_GET['action']) && $_GET['action'] === 'add_contact') {
            addContact($pdo, $userId);
        }
        break;
        
    default:
        jsonResponse(['error' => 'Método não permitido'], 405);
}

function getUser($pdo, $id, $currentUserId) {
    $stmt = $pdo->prepare("SELECT id, username, name, phone, avatar, status, is_online, last_seen FROM users WHERE id = ?");
    $stmt->execute([$id]);
    $user = $stmt->fetch();
    
    if (!$user) {
        jsonResponse(['error' => 'Usuário não encontrado'], 404);
    }
    
    // Verificar se é contato
    $stmt = $pdo->prepare("SELECT * FROM contacts WHERE user_id = ? AND contact_id = ?");
    $stmt->execute([$currentUserId, $id]);
    $user['is_contact'] = $stmt->fetch() ? true : false;
    
    jsonResponse($user);
}

function getAllUsers($pdo, $currentUserId) {
    $stmt = $pdo->prepare("SELECT id, username, name, phone, avatar, status, is_online, last_seen FROM users WHERE id != ?");
    $stmt->execute([$currentUserId]);
    $users = $stmt->fetchAll();
    jsonResponse($users);
}

function searchUsers($pdo, $query, $currentUserId) {
    $search = "%$query%";
    $stmt = $pdo->prepare("SELECT id, username, name, phone, avatar, status, is_online FROM users WHERE id != ? AND (name LIKE ? OR phone LIKE ? OR username LIKE ?)");
    $stmt->execute([$currentUserId, $search, $search, $search]);
    $users = $stmt->fetchAll();
    jsonResponse($users);
}

function getContacts($pdo, $userId) {
    $stmt = $pdo->prepare("
        SELECT u.id, u.username, u.name, u.phone, u.avatar, u.status, u.is_online, u.last_seen, c.name as contact_name
        FROM contacts c
        JOIN users u ON c.contact_id = u.id
        WHERE c.user_id = ?
        ORDER BY u.name ASC
    ");
    $stmt->execute([$userId]);
    $contacts = $stmt->fetchAll();
    
    // Para cada contato, buscar última mensagem
    foreach ($contacts as &$contact) {
        $stmt = $pdo->prepare("
            SELECT m.* FROM messages m
            JOIN conversations conv ON m.conversation_id = conv.id
            WHERE (conv.user1_id = ? AND conv.user2_id = ?) OR (conv.user1_id = ? AND conv.user2_id = ?)
            ORDER BY m.created_at DESC
            LIMIT 1
        ");
        $stmt->execute([$userId, $contact['id'], $contact['id'], $userId]);
        $contact['last_message'] = $stmt->fetch();
        
        // Contar mensagens não lidas
        $stmt = $pdo->prepare("
            SELECT COUNT(*) as count FROM messages m
            JOIN conversations conv ON m.conversation_id = conv.id
            WHERE m.sender_id = ? AND m.receiver_id = ? AND m.is_read = 0
        ");
        $stmt->execute([$contact['id'], $userId]);
        $contact['unread_count'] = $stmt->fetch()['count'];
    }
    
    jsonResponse($contacts);
}

function updateUser($pdo, $userId) {
    $input = json_decode(file_get_contents('php://input'), true);
    $allowedFields = ['name', 'status', 'email'];
    $updates = [];
    $values = [];
    
    foreach ($allowedFields as $field) {
        if (isset($input[$field])) {
            $updates[] = "$field = ?";
            $values[] = sanitize($input[$field]);
        }
    }
    
    if (empty($updates)) {
        jsonResponse(['error' => 'Nenhum campo para atualizar'], 400);
    }
    
    $values[] = $userId;
    $sql = "UPDATE users SET " . implode(', ', $updates) . " WHERE id = ?";
    $pdo->prepare($sql)->execute($values);
    
    jsonResponse(['success' => true, 'message' => 'Perfil atualizado']);
}

function addContact($pdo, $userId) {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!isset($input['contact_id'])) {
        jsonResponse(['error' => 'ID do contato é obrigatório'], 400);
    }
    
    $contactId = intval($input['contact_id']);
    $name = isset($input['name']) ? sanitize($input['name']) : null;
    
    try {
        $stmt = $pdo->prepare("INSERT INTO contacts (user_id, contact_id, name) VALUES (?, ?, ?)");
        $stmt->execute([$userId, $contactId, $name]);
        jsonResponse(['success' => true, 'message' => 'Contato adicionado']);
    } catch (PDOException $e) {
        jsonResponse(['error' => 'Erro ao adicionar contato'], 500);
    }
}
?>
