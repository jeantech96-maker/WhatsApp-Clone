<?php
require_once 'config.php';

$userId = requireAuth();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        if (isset($_GET['id'])) {
            getGroup($pdo, $_GET['id'], $userId);
        } else {
            getUserGroups($pdo, $userId);
        }
        break;
        
    case 'POST':
        $action = isset($_GET['action']) ? $_GET['action'] : 'create';
        switch ($action) {
            case 'create':
                createGroup($pdo, $userId);
                break;
            case 'message':
                sendGroupMessage($pdo, $userId);
                break;
            case 'join':
                joinGroup($pdo, $userId);
                break;
        }
        break;
        
    default:
        jsonResponse(['error' => 'Método não permitido'], 405);
}

function getUserGroups($pdo, $userId) {
    $stmt = $pdo->prepare("
        SELECT g.*, gm.is_admin, 
            (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) as member_count
        FROM chat_groups g
        JOIN group_members gm ON g.id = gm.group_id
        WHERE gm.user_id = ?
        ORDER BY g.created_at DESC
    ");
    $stmt->execute([$userId]);
    $groups = $stmt->fetchAll();
    jsonResponse($groups);
}

function getGroup($pdo, $groupId, $userId) {
    $stmt = $pdo->prepare("
        SELECT g.*, 
            (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) as member_count
        FROM chat_groups g
        JOIN group_members gm ON g.id = gm.group_id
        WHERE g.id = ? AND gm.user_id = ?
    ");
    $stmt->execute([$groupId, $userId]);
    $group = $stmt->fetch();
    
    if (!$group) {
        jsonResponse(['error' => 'Grupo não encontrado'], 404);
    }
    
    // Buscar membros
    $stmt = $pdo->prepare("
        SELECT u.id, u.name, u.avatar, u.is_online, gm.is_admin, gm.joined_at
        FROM group_members gm
        JOIN users u ON gm.user_id = u.id
        WHERE gm.group_id = ?
    ");
    $stmt->execute([$groupId]);
    $group['members'] = $stmt->fetchAll();
    
    // Buscar mensagens
    $stmt = $pdo->prepare("
        SELECT gm.*, u.name as sender_name, u.avatar as sender_avatar
        FROM group_messages gm
        JOIN users u ON gm.sender_id = u.id
        WHERE gm.group_id = ?
        ORDER BY gm.created_at ASC
    ");
    $stmt->execute([$groupId]);
    $group['messages'] = $stmt->fetchAll();
    
    jsonResponse($group);
}

function createGroup($pdo, $userId) {
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (!isset($input['name'])) {
        jsonResponse(['error' => 'Nome do grupo é obrigatório'], 400);
    }
    
    $name = sanitize($input['name']);
    $description = isset($input['description']) ? sanitize($input['description']) : null;
    $members = isset($input['members']) ? $input['members'] : [];
    
    $pdo->beginTransaction();
    
    try {
        $stmt = $pdo->prepare("INSERT INTO chat_groups (name, description, created_by) VALUES (?, ?, ?)");
        $stmt->execute([$name, $description, $userId]);
        $groupId = $pdo->lastInsertId();
        
        // Adicionar criador como admin
        $pdo->prepare("INSERT INTO group_members (group_id, user_id, is_admin) VALUES (?, ?, 1)")
            ->execute([$groupId, $userId]);
        
        // Adicionar membros
        foreach ($members as $memberId) {
            $pdo->prepare("INSERT INTO group_members (group_id, user_id) VALUES (?, ?)")
                ->execute([$groupId, intval($memberId)]);
        }
        
        $pdo->commit();
        jsonResponse(['success' => true, 'group_id' => $groupId]);
    } catch (Exception $e) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Erro ao criar grupo'], 500);
    }
}

function sendGroupMessage($pdo, $userId) {
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (!isset($input['group_id']) || !isset($input['content'])) {
        jsonResponse(['error' => 'Dados incompletos'], 400);
    }
    
    $groupId = intval($input['group_id']);
    $content = $input['content'];
    $messageType = isset($input['message_type']) ? $input['message_type'] : 'text';
    $fileUrl = isset($input['file_url']) ? $input['file_url'] : null;
    
    // Verificar se é membro
    $stmt = $pdo->prepare("SELECT * FROM group_members WHERE group_id = ? AND user_id = ?");
    $stmt->execute([$groupId, $userId]);
    if (!$stmt->fetch()) {
        jsonResponse(['error' => 'Você não é membro deste grupo'], 403);
    }
    
    $stmt = $pdo->prepare("
        INSERT INTO group_messages (group_id, sender_id, content, message_type, file_url)
        VALUES (?, ?, ?, ?, ?)
    ");
    $stmt->execute([$groupId, $userId, $content, $messageType, $fileUrl]);
    
    jsonResponse(['success' => true, 'message_id' => $pdo->lastInsertId()]);
}

function joinGroup($pdo, $userId) {
    $input = json_decode(file_get_contents('php://input'), true);
    $groupId = intval($input['group_id']);
    
    try {
        $pdo->prepare("INSERT INTO group_members (group_id, user_id) VALUES (?, ?)")
            ->execute([$groupId, $userId]);
        jsonResponse(['success' => true]);
    } catch (PDOException $e) {
        jsonResponse(['error' => 'Já é membro ou grupo não existe'], 400);
    }
}
?>
