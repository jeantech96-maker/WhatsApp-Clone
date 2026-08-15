/**
 * WhatsApp Clone - Aplicação Principal
 * Gerencia autenticação, chat em tempo real, e interface
 */

const API_URL = 'api/';
const WS_URL = 'ws://localhost:8080';

class WhatsAppApp {
    constructor() {
        this.currentUser = null;
        this.currentChat = null;
        this.contacts = [];
        this.messages = [];
        this.socket = null;
        this.messagePolling = null;
        this.typingTimeout = null;
        this.isRecording = false;
        this.emojiList = ['😀','😃','😄','😁','😆','😅','🤣','😂','🙂','🙃','😉','😊','😇','🥰','😍','🤩','😘','😗','☺️','😚','😙','🥲','😋','😛','😝','😜','🤪','🤨','🧐','🤓','😎','🥸','🤩','🥳','😏','😒','😞','😔','😟','😕','🙁','☹️','😣','😖','😫','😩','🥺','😢','😭','😤','😠','😡','🤬','🤯','😳','🥵','🥶','😱','😨','😰','😥','😓','🤗','🤔','🤭','🤫','🤥','😶','😐','😑','😬','🙄','😯','😦','😧','😮','😲','🥱','😴','🤤','😪','😵','🤐','🥴','🤢','🤮','🤧','😷','🤒','🤕','🤑','🤠','😈','👿','👹','👺','🤡','💩','👻','💀','☠️','👽','👾','🤖','🎃','😺','😸','😹','😻','😼','😽','🙀','😿','😾','❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','👍','👎','👏','🙌','👐','🤲','🤝','🙏','✌️','🤞','🤟','🤘','👌','🤌','🤏','👈','👉','👆','👇','☝️','✋','🤚','🖐️','🖖','👋','🤙','💪','🦾','🖕','✍️','🙏','💋','❤️','🔥','✨','🎉','💯'];
    }

    init() {
        this.checkAuth();
        this.setupEventListeners();
    }

    checkAuth() {
        const userData = localStorage.getItem('whatsapp_user');
        if (userData) {
            this.currentUser = JSON.parse(userData);
            this.showChatInterface();
            this.connectWebSocket();
            this.loadContacts();
        } else {
            this.showLoginInterface();
        }
    }

    // ==== AUTENTICAÇÃO ====
    async login(username, password) {
        try {
            const response = await fetch(`${API_URL}auth.php?action=login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.currentUser = data.user;
                localStorage.setItem('whatsapp_user', JSON.stringify(data.user));
                this.showToast('Login realizado com sucesso!', 'success');
                this.showChatInterface();
                this.connectWebSocket();
                this.loadContacts();
            } else {
                this.showToast(data.error || 'Erro no login', 'error');
            }
        } catch (error) {
            this.showToast('Erro de conexão', 'error');
        }
    }

    async register(userData) {
        try {
            const response = await fetch(`${API_URL}auth.php?action=register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(userData)
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showToast('Cadastro realizado! Faça login.', 'success');
                this.toggleAuthMode();
            } else {
                this.showToast(data.error || 'Erro no cadastro', 'error');
            }
        } catch (error) {
            this.showToast('Erro de conexão', 'error');
        }
    }

    logout() {
        fetch(`${API_URL}auth.php?action=logout`, { method: 'POST' });
        localStorage.removeItem('whatsapp_user');
        this.currentUser = null;
        if (this.socket) this.socket.close();
        this.showLoginInterface();
    }

    // ==== WEBSOCKET ====
    connectWebSocket() {
        if (!this.currentUser) return;
        
        try {
            this.socket = new WebSocket(`${WS_URL}?userId=${this.currentUser.id}`);
            
            this.socket.onopen = () => {
                console.log('WebSocket conectado');
                this.socket.send(JSON.stringify({
                    type: 'auth',
                    userId: this.currentUser.id
                }));
            };
            
            this.socket.onmessage = (event) => {
                const data = JSON.parse(event.data);
                this.handleWebSocketMessage(data);
            };
            
            this.socket.onclose = () => {
                console.log('WebSocket desconectado, reconectando...');
                setTimeout(() => this.connectWebSocket(), 3000);
            };
            
            this.socket.onerror = (error) => {
                console.error('WebSocket erro:', error);
            };
        } catch (e) {
            console.log('WebSocket não disponível, usando polling');
            this.startMessagePolling();
        }
    }

    handleWebSocketMessage(data) {
        switch (data.type) {
            case 'new_message':
                if (this.currentChat && this.currentChat.id === data.senderId) {
                    this.addMessageToChat({
                        sender_id: data.senderId,
                        content: data.content,
                        message_type: data.messageType || 'text',
                        created_at: new Date(data.timestamp).toISOString(),
                        is_read: 0,
                        sender_name: this.currentChat.name
                    });
                    this.markAsRead(data.senderId);
                } else {
                    this.showToast(`Nova mensagem de ${data.sender_name || 'Contato'}`, 'success');
                    this.loadContacts();
                }
                break;
                
            case 'typing':
                if (this.currentChat && this.currentChat.id === data.senderId) {
                    this.showTypingIndicator(data.isTyping);
                }
                break;
                
            case 'delivered':
                this.updateMessageStatus('delivered');
                break;
                
            case 'read_receipt':
                this.updateMessageStatus('read');
                break;
                
            case 'user_status':
                this.updateUserStatus(data.userId, data.online);
                break;
        }
    }

    startMessagePolling() {
        this.messagePolling = setInterval(() => {
            if (this.currentChat) {
                this.loadMessages(this.currentChat.id);
            }
            this.loadContacts();
        }, 3000);
    }

    // ==== CONTATOS ====
    async loadContacts() {
        try {
            const response = await fetch(`${API_URL}users.php?contacts=1`);
            const data = await response.json();
            
            if (Array.isArray(data)) {
                this.contacts = data;
                this.renderContacts();
            }
        } catch (error) {
            console.error('Erro ao carregar contatos:', error);
        }
    }

    renderContacts() {
        const container = document.getElementById('chatList');
        if (!container) return;
        
        if (this.contacts.length === 0) {
            container.innerHTML = `
                <div class="text-center p-5 text-muted">
                    <i class="bi bi-people" style="font-size:2.5rem;opacity:0.4"></i>
                    <p class="mt-3" style="font-size:0.88rem">Nenhum contato encontrado</p>
                </div>
            `;
            return;
        }
        
        container.innerHTML = this.contacts.map(contact => {
            const lastMsg = contact.last_message;
            const time = lastMsg ? this.formatTime(lastMsg.created_at) : '';
            const preview = lastMsg ? 
                (lastMsg.message_type === 'text' ? this.escapeHtml(lastMsg.content) : `📎 ${lastMsg.message_type}`) : 
                (contact.status || '');
            const hasUnread = contact.unread_count > 0;
            
            return `
                <div class="chat-item ${this.currentChat?.id === contact.id ? 'active' : ''}" 
                     onclick="app.openChat(${contact.id}, '${this.escapeAttr(contact.name)}', '${this.escapeAttr(contact.avatar || '')')">
                    <div class="avatar-container">
                        <img src="${contact.avatar || 'assets/images/default-avatar.svg'}" 
                             alt="${this.escapeAttr(contact.name)}" class="avatar"
                             onerror="this.src='assets/images/default-avatar.svg'">
                        ${contact.is_online ? '<span class="online-indicator"></span>' : ''}
                    </div>
                    <div class="chat-info">
                        <div class="chat-header">
                            <span class="chat-name">${this.escapeHtml(contact.name)}</span>
                            <span class="chat-time ${hasUnread ? 'has-unread' : ''}">${time}</span>
                        </div>
                        <div class="chat-preview">
                            <span class="last-message">${preview}</span>
                            ${hasUnread ? `<span class="unread-badge">${contact.unread_count}</span>` : ''}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // ==== CHAT ====
    async openChat(userId, name, avatar) {
        this.currentChat = { id: userId, name, avatar };
        
        // Atualizar UI
        document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
        event?.currentTarget?.classList.add('active');
        
        // Mostrar área de chat
        document.getElementById('chatArea').classList.remove('d-none');
        document.getElementById('emptyState').classList.add('d-none');
        
        // Atualizar header
        document.getElementById('chatUserName').textContent = name;
        document.getElementById('chatUserAvatar').src = avatar || 'assets/images/default-avatar.svg';
        document.getElementById('chatUserStatus').textContent = 'carregando...';
        document.getElementById('chatUserStatus').className = 'status';
        
        // Carregar mensagens
        await this.loadMessages(userId);
        
        // Marcar como lido
        this.markAsRead(userId);
        
        // Em mobile, esconder sidebar
        if (window.innerWidth <= 768) {
            document.getElementById('sidebar').classList.add('hidden');
        }
    }

    async loadMessages(userId) {
        try {
            const response = await fetch(`${API_URL}messages.php?user_id=${userId}`);
            const data = await response.json();
            
            if (data.messages) {
                this.renderMessages(data.messages);
            }
        } catch (error) {
            console.error('Erro ao carregar mensagens:', error);
        }
    }

    renderMessages(messages) {
        const container = document.getElementById('messagesContainer');
        if (!container) return;
        
        if (messages.length === 0) {
            container.innerHTML = `
                <div class="text-center text-muted mt-5">
                    <i class="bi bi-chat-dots" style="font-size:2rem;opacity:0.4"></i>
                    <p class="mt-2" style="font-size:0.88rem">Inicie uma conversa</p>
                </div>
            `;
            return;
        }
        
        // Add tail class to first message of each group
        let html = '';
        let prevType = null;
        
        messages.forEach((msg, i) => {
            const isSent = msg.sender_id === this.currentUser?.id;
            const currentType = isSent ? 'sent' : 'received';
            const hasTail = currentType !== prevType;
            const msgHtml = this.createMessageHTML(msg, hasTail);
            html += msgHtml;
            prevType = currentType;
        });
        
        container.innerHTML = html;
        this.scrollToBottom();
    }

    createMessageHTML(msg, hasTail = true) {
        const isSent = msg.sender_id === this.currentUser?.id;
        const time = this.formatTime(msg.created_at);
        const tailClass = hasTail ? 'has-tail' : '';
        
        let content = '';
        if (msg.message_type === 'image') {
            content = `<img src="${msg.file_url}" class="message-image" onclick="window.open('${msg.file_url}')">`;
        } else if (msg.message_type === 'document' || msg.message_type === 'video' || msg.message_type === 'audio') {
            content = `
                <div class="file-message">
                    <i class="bi bi-${this.getFileIcon(msg.message_type)}"></i>
                    <div class="file-info">
                        <div class="file-name">${msg.file_name || 'Arquivo'}</div>
                        <div class="file-size">${this.formatFileSize(msg.file_size)}</div>
                    </div>
                </div>
            `;
        } else {
            content = `<div class="message-content">${this.escapeHtml(msg.content)}</div>`;
        }
        
        const status = isSent ? `
            <span class="message-status ${msg.is_read ? 'read' : ''}">
                <i class="bi bi-${msg.is_read ? 'check2-all' : 'check2'}"></i>
            </span>
        ` : '';
        
        return `
            <div class="message ${isSent ? 'sent' : 'received'} ${tailClass}">
                ${content}
                <div class="message-meta">
                    <span>${time}</span>
                    ${status}
                </div>
            </div>
        `;
    }

    async sendMessage() {
        const input = document.getElementById('messageInput');
        const content = input.value.trim();
        
        if (!content || !this.currentChat) return;
        
        // Adicionar mensagem localmente
        const tempMsg = {
            sender_id: this.currentUser.id,
            content: content,
            message_type: 'text',
            created_at: new Date().toISOString(),
            is_read: 0,
            is_delivered: 0
        };
        
        this.addMessageToChat(tempMsg);
        input.value = '';
        
        // Toggle mic/send
        const micBtn = document.getElementById('micBtn');
        const sendBtn = document.getElementById('sendBtn');
        if (micBtn && sendBtn) {
            micBtn.classList.remove('d-none');
            sendBtn.classList.add('d-none');
        }
        
        // Enviar via API
        try {
            const response = await fetch(`${API_URL}messages.php`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    receiver_id: this.currentChat.id,
                    content: content,
                    message_type: 'text'
                })
            });
            
            const data = await response.json();
            
            // Enviar via WebSocket
            if (this.socket && this.socket.readyState === WebSocket.OPEN) {
                this.socket.send(JSON.stringify({
                    type: 'message',
                    senderId: this.currentUser.id,
                    receiverId: this.currentChat.id,
                    content: content,
                    messageType: 'text'
                }));
            }
            
            this.loadContacts();
        } catch (error) {
            this.showToast('Erro ao enviar mensagem', 'error');
        }
    }

    addMessageToChat(msg) {
        const container = document.getElementById('messagesContainer');
        const emptyState = container.querySelector('.text-center');
        if (emptyState) emptyState.remove();
        
        // Check if previous message was same type to determine tail
        const lastMsg = container.querySelector('.message:last-child');
        const isSent = msg.sender_id === this.currentUser?.id;
        const currentType = isSent ? 'sent' : 'received';
        const lastType = lastMsg ? (lastMsg.classList.contains('sent') ? 'sent' : 'received') : null;
        const hasTail = currentType !== lastType;
        
        const html = this.createMessageHTML(msg, hasTail);
        container.insertAdjacentHTML('beforeend', html);
        this.scrollToBottom();
    }

    async sendFile(file, type) {
        if (!this.currentChat) return;
        
        const formData = new FormData();
        formData.append('file', file);
        
        try {
            const response = await fetch(`${API_URL}upload.php`, {
                method: 'POST',
                body: formData
            });
            
            const data = await response.json();
            
            if (data.success) {
                await fetch(`${API_URL}messages.php`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        receiver_id: this.currentChat.id,
                        content: type === 'image' ? '📷 Imagem' : '📎 Arquivo',
                        message_type: type,
                        file_url: data.file_url,
                        file_name: data.file_name
                    })
                });
                
                this.loadMessages(this.currentChat.id);
                this.loadContacts();
            }
        } catch (error) {
            this.showToast('Erro ao enviar arquivo', 'error');
        }
    }

    async markAsRead(senderId) {
        try {
            await fetch(`${API_URL}messages.php`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sender_id: senderId })
            });
            this.loadContacts();
        } catch (error) {
            console.error('Erro ao marcar como lido:', error);
        }
    }

    // ==== UI HELPERS ====
    showLoginInterface() {
        document.getElementById('loginPage').classList.remove('d-none');
        document.getElementById('chatApp').classList.add('d-none');
    }

    showChatInterface() {
        document.getElementById('loginPage').classList.add('d-none');
        document.getElementById('chatApp').classList.remove('d-none');
        
        // Set current user info
        if (this.currentUser) {
            document.getElementById('currentUserName').textContent = this.currentUser.name || this.currentUser.username;
            document.getElementById('currentUserAvatar').src = this.currentUser.avatar || 'assets/images/default-avatar.svg';
        }
    }

    toggleAuthMode() {
        const loginForm = document.getElementById('loginForm');
        const registerForm = document.getElementById('registerForm');
        
        if (loginForm.classList.contains('d-none')) {
            loginForm.classList.remove('d-none');
            registerForm.classList.add('d-none');
        } else {
            loginForm.classList.add('d-none');
            registerForm.classList.remove('d-none');
        }
    }

    showTypingIndicator(show) {
        const indicator = document.getElementById('typingIndicator');
        if (indicator) {
            indicator.classList.toggle('show', show);
            if (show) this.scrollToBottom();
        }
    }

    updateUserStatus(userId, online) {
        const contact = this.contacts.find(c => c.id === userId);
        if (contact) {
            contact.is_online = online;
            this.renderContacts();
        }
        
        if (this.currentChat && this.currentChat.id === userId) {
            const statusEl = document.getElementById('chatUserStatus');
            statusEl.textContent = online ? 'online' : 'offline';
            statusEl.className = online ? 'status online' : 'status';
        }
    }

    updateMessageStatus(status) {
        // Atualizar ícones de status das mensagens
    }

    scrollToBottom() {
        const container = document.getElementById('messagesContainer');
        if (container) {
            requestAnimationFrame(() => {
                container.scrollTop = container.scrollHeight;
            });
        }
    }

    formatTime(dateString) {
        if (!dateString) return '';
        const date = new Date(dateString);
        return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    }

    formatFileSize(bytes) {
        if (!bytes) return '';
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(1024));
        return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
    }

    getFileIcon(type) {
        const icons = {
            image: 'image',
            video: 'film',
            audio: 'music-note-beamed',
            document: 'file-earmark'
        };
        return icons[type] || 'file-earmark';
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    escapeAttr(text) {
        return text.replace(/'/g, "\\'").replace(/"/g, '&quot;');
    }

    showToast(message, type = 'success') {
        const container = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        toast.className = `toast-notification ${type}`;
        toast.innerHTML = `
            <i class="bi bi-${type === 'success' ? 'check-circle-fill' : 'exclamation-circle-fill'}"></i>
            <span>${message}</span>
        `;
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(120%)';
            toast.style.transition = 'all 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    // ==== EMOJI PICKER ====
    toggleEmojiPicker() {
        const picker = document.getElementById('emojiPicker');
        picker.classList.toggle('show');
        // Close attach menu if open
        document.getElementById('attachMenu')?.classList.remove('show');
    }

    renderEmojiPicker() {
        const picker = document.getElementById('emojiPicker');
        picker.innerHTML = this.emojiList.map(emoji => 
            `<span onclick="app.insertEmoji('${emoji}')">${emoji}</span>`
        ).join('');
    }

    insertEmoji(emoji) {
        const input = document.getElementById('messageInput');
        input.value += emoji;
        input.focus();
        // Trigger input event for mic/send toggle
        input.dispatchEvent(new Event('input'));
    }

    // ==== ANEXOS ====
    toggleAttachMenu() {
        const menu = document.getElementById('attachMenu');
        menu.classList.toggle('show');
        // Close emoji picker if open
        document.getElementById('emojiPicker')?.classList.remove('show');
    }

    // ==== EVENT LISTENERS ====
    setupEventListeners() {
        // Login
        document.getElementById('loginForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const btn = e.target.querySelector('button[type=submit]');
            btn.disabled = true;
            btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Entrando...';
            const username = document.getElementById('loginUsername').value;
            const password = document.getElementById('loginPassword').value;
            this.login(username, password).finally(() => {
                btn.disabled = false;
                btn.innerHTML = '<i class="bi bi-box-arrow-in-right me-2"></i>Entrar';
            });
        });

        // Register
        document.getElementById('registerForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const btn = e.target.querySelector('button[type=submit]');
            btn.disabled = true;
            btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Cadastrando...';
            const data = {
                username: document.getElementById('regUsername').value,
                password: document.getElementById('regPassword').value,
                name: document.getElementById('regName').value,
                phone: document.getElementById('regPhone').value,
                email: document.getElementById('regEmail').value
            };
            this.register(data).finally(() => {
                btn.disabled = false;
                btn.innerHTML = '<i class="bi bi-person-check me-2"></i>Cadastrar';
            });
        });

        // Mensagem
        document.getElementById('messageInput')?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
            
            // Typing indicator
            if (this.socket && this.currentChat) {
                this.socket.send(JSON.stringify({
                    type: 'typing',
                    senderId: this.currentUser.id,
                    receiverId: this.currentChat.id,
                    isTyping: true
                }));
                
                clearTimeout(this.typingTimeout);
                this.typingTimeout = setTimeout(() => {
                    this.socket.send(JSON.stringify({
                        type: 'typing',
                        senderId: this.currentUser.id,
                        receiverId: this.currentChat.id,
                        isTyping: false
                    }));
                }, 2000);
            }
        });

        // File upload
        document.getElementById('fileInput')?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const type = file.type.startsWith('image/') ? 'image' : 
                            file.type.startsWith('video/') ? 'video' :
                            file.type.startsWith('audio/') ? 'audio' : 'document';
                this.sendFile(file, type);
            }
        });

        // Fechar menus ao clicar fora
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.emoji-picker') && !e.target.closest('[onclick*="emoji"]')) {
                document.getElementById('emojiPicker')?.classList.remove('show');
            }
            if (!e.target.closest('.attach-menu') && !e.target.closest('[onclick*="attach"]')) {
                document.getElementById('attachMenu')?.classList.remove('show');
            }
        });

        // Voltar em mobile
        document.getElementById('backBtn')?.addEventListener('click', () => {
            document.getElementById('sidebar').classList.remove('hidden');
            document.getElementById('chatArea').classList.add('d-none');
            document.getElementById('emptyState').classList.remove('d-none');
            this.currentChat = null;
        });
    }
}

// Inicializar app
const app = new WhatsAppApp();
document.addEventListener('DOMContentLoaded', () => {
    app.init();
    app.renderEmojiPicker();
});