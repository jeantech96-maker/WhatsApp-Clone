<?php
require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$input = json_decode(file_get_contents('php://input'), true);

switch ($method) {
    case 'POST':
        $action = isset($_GET['action']) ? $_GET['action'] : '';
        
        switch ($action) {
            case 'register':
                register($pdo, $input);
                break;
            case 'login':
                login($pdo, $input);
                break;
            case 'logout':
                logout($pdo);
                break;
            default:
                jsonResponse(['error' => 'Ação inválida'], 400);
        }
        break;
        
    default:
        jsonResponse(['error' => 'Método não permitido'], 405);
}

function register($pdo, $data) {
    if (!isset($data['username']) || !isset($data['password']) || !isset($data['name']) || !isset($data['phone'])) {
        jsonResponse(['error' => 'Dados incompletos'], 400);
    }
    
    $username = sanitize($data['username']);
    $password = password_hash($data['password'], PASSWORD_BCRYPT);
    $name = sanitize($data['name']);
    $phone = sanitize($data['phone']);
    $email = isset($data['email']) ? sanitize($data['email']) : null;
    
    try {
        $stmt = $pdo->prepare("INSERT INTO users (username, password, name, phone, email) VALUES (?, ?, ?, ?, ?)");
        $stmt->execute([$username, $password, $name, $phone, $email]);
        $userId = $pdo->lastInsertId();
        
        $_SESSION['user_id'] = $userId;
        
        jsonResponse([
            'success' => true,
            'message' => 'Usuário registrado com sucesso',
            'user' => [
                'id' => $userId,
                'username' => $username,
                'name' => $name,
                'phone' => $phone
            ]
        ]);
    } catch (PDOException $e) {
        if ($e->getCode() == 23000) {
            jsonResponse(['error' => 'Usuário ou telefone já cadastrado'], 409);
        }
        jsonResponse(['error' => 'Erro ao registrar usuário'], 500);
    }
}

function login($pdo, $data) {
    if (!isset($data['username']) || !isset($data['password'])) {
        jsonResponse(['error' => 'Dados incompletos'], 400);
    }
    
    $username = sanitize($data['username']);
    $password = $data['password'];
    
    $stmt = $pdo->prepare("SELECT * FROM users WHERE username = ? OR phone = ?");
    $stmt->execute([$username, $username]);
    $user = $stmt->fetch();
    
    if (!$user || !password_verify($password, $user['password'])) {
        jsonResponse(['error' => 'Credenciais inválidas'], 401);
    }
    
    // Atualizar status online
    $pdo->prepare("UPDATE users SET is_online = 1, last_seen = NOW() WHERE id = ?")
        ->execute([$user['id']]);
    
    $_SESSION['user_id'] = $user['id'];
    
    jsonResponse([
        'success' => true,
        'token' => session_id(),
        'user' => [
            'id' => $user['id'],
            'username' => $user['username'],
            'name' => $user['name'],
            'phone' => $user['phone'],
            'avatar' => $user['avatar'],
            'status' => $user['status']
        ]
    ]);
}

function logout($pdo) {
    if (isset($_SESSION['user_id'])) {
        $pdo->prepare("UPDATE users SET is_online = 0, last_seen = NOW() WHERE id = ?")
            ->execute([$_SESSION['user_id']]);
    }
    session_destroy();
    jsonResponse(['success' => true, 'message' => 'Logout realizado']);
}
?>
