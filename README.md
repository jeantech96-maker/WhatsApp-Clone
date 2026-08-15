# WhatsApp Clone

Um aplicativo completo de mensagens instantâneas inspirado no WhatsApp, desenvolvido com HTML, CSS, JavaScript, Bootstrap, PHP e Java.

## 🚀 Tecnologias

- **Frontend:** HTML5, CSS3, JavaScript (ES6+), Bootstrap 5
- **Backend:** PHP 7.4+ com PDO/MySQL
- **WebSocket:** Java (Java-WebSocket) para chat em tempo real
- **Banco de Dados:** MySQL/MariaDB

## 📁 Estrutura do Projeto

```
whatsapp-clone/
├── index.html              # Página principal (login + chat)
├── api/                    # Backend PHP
│   ├── config.php          # Configurações e conexão DB
│   ├── auth.php            # Autenticação (login/register/logout)
│   ├── users.php           # Gerenciamento de usuários e contatos
│   ├── messages.php        # Envio e recebimento de mensagens
│   ├── groups.php          # Grupos de chat
│   └── upload.php          # Upload de arquivos
├── assets/
│   ├── css/style.css       # Estilos customizados
│   ├── js/app.js           # Lógica frontend
│   └── uploads/            # Arquivos enviados
├── database/
│   └── schema.sql          # Script de criação do banco
├── java/                   # Servidor WebSocket
│   ├── pom.xml             # Configuração Maven
│   └── src/main/java/com/whatsapp/websocket/
│       ├── ChatServer.java       # Servidor WebSocket
│       └── MessageHandler.java   # Persistência de mensagens
└── README.md
```

## ⚙️ Instalação

### 1. Banco de Dados

Execute o script SQL no MySQL:

```bash
mysql -u root -p < database/schema.sql
```

Ou importe via phpMyAdmin.

### 2. Backend PHP

1. Copie os arquivos para o diretório do servidor web (ex: `htdocs/whatsapp-clone/`)
2. Ajuste as credenciais do banco em `api/config.php` se necessário
3. Certifique-se de que a pasta `assets/uploads/` tem permissão de escrita

### 3. Servidor WebSocket (Java)

Requisitos: Java 11+, Maven 3.6+

```bash
cd java/
mvn clean package
java -jar target/whatsapp-clone-websocket-1.0.0.jar
```

O servidor iniciará na porta **8080**.

### 4. Acesso

Abra no navegador: `http://localhost/whatsapp-clone/`

## 🔑 Usuários de Teste

| Usuário | Senha | Nome |
|---------|-------|------|
| joao_silva | password | João Silva |
| maria_souza | password | Maria Souza |
| pedro_costa | password | Pedro Costa |
| ana_paula | password | Ana Paula |

## ✨ Funcionalidades

### Mensagens
- ✅ Chat em tempo real (WebSocket)
- ✅ Envio de mensagens de texto
- ✅ Indicadores de entrega e leitura
- ✅ Indicador de "digitando..."
- ✅ Mensagens com data/hora

### Mídia
- ✅ Envio de imagens
- ✅ Envio de vídeos
- ✅ Envio de áudio
- ✅ Envio de documentos

### Contatos
- ✅ Lista de conversas
- ✅ Status online/offline
- ✅ Última mensagem preview
- ✅ Contador de não lidas

### Grupos
- ✅ Criação de grupos
- ✅ Adição de membros
- ✅ Mensagens em grupo
- ✅ Administradores

### Interface
- ✅ Design responsivo (mobile/desktop)
- ✅ Tema estilo WhatsApp
- ✅ Seletor de emojis
- ✅ Menu de anexos
- ✅ Notificações toast

## 🔧 Configurações

### Alterar porta do WebSocket

Edite `java/src/main/java/com/whatsapp/websocket/ChatServer.java`:
```java
private static final int PORT = 8080; // Altere para a porta desejada
```

Ou passe como argumento:
```bash
java -jar target/whatsapp-clone-websocket-1.0.0.jar 9090
```

### Configuração do banco

Edite `api/config.php`:
```php
$db_host = 'localhost';
$db_name = 'whatsapp_clone';
$db_user = 'root';
$db_pass = 'sua_senha';
```

## 📱 Screenshots

- Login moderno com tema verde WhatsApp
- Interface de chat com lista de conversas
- Área de mensagens com bubbles
- Suporte mobile responsivo

## 🛡️ Segurança

- Senhas hasheadas com bcrypt
- Proteção XSS nos inputs
- Validação de tipos de arquivo no upload
- Sessões PHP para autenticação

## 📝 Licença

Este projeto é apenas para fins educacionais.

## 🤝 Contribuição

Sinta-se à vontade para forkar e contribuir com melhorias!
