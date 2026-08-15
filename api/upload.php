<?php
require_once 'config.php';

$userId = requireAuth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Método não permitido'], 405);
}

if (!isset($_FILES['file'])) {
    jsonResponse(['error' => 'Nenhum arquivo enviado'], 400);
}

$file = $_FILES['file'];
$uploadDir = '../assets/uploads/';

// Criar diretório se não existir
if (!file_exists($uploadDir)) {
    mkdir($uploadDir, 0777, true);
}

// Validar tipo
$allowedTypes = [
    'image' => ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    'audio' => ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp3'],
    'video' => ['video/mp4', 'video/webm', 'video/ogg'],
    'document' => ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']
];

$fileType = '';
foreach ($allowedTypes as $type => $mimes) {
    if (in_array($file['type'], $mimes)) {
        $fileType = $type;
        break;
    }
}

if (empty($fileType)) {
    jsonResponse(['error' => 'Tipo de arquivo não suportado'], 400);
}

// Gerar nome único
$extension = pathinfo($file['name'], PATHINFO_EXTENSION);
$fileName = uniqid() . '_' . time() . '.' . $extension;
$uploadPath = $uploadDir . $fileName;

if (move_uploaded_file($file['tmp_name'], $uploadPath)) {
    jsonResponse([
        'success' => true,
        'file_url' => 'assets/uploads/' . $fileName,
        'file_name' => $file['name'],
        'file_size' => $file['size'],
        'file_type' => $fileType
    ]);
} else {
    jsonResponse(['error' => 'Erro ao fazer upload'], 500);
}
?>
