document.addEventListener('DOMContentLoaded', () => {
    const messageBox = document.getElementById('message-box');
    const userInput = document.getElementById('userInput');
    const messageInput = document.getElementById('messageInput');
    const sendBtn = document.getElementById('sendBtn');
    const status = document.getElementById('connection-status');

    const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyshTOuy0-SopNZpvP9_nAetIk_9ihZiIDudcGzU_9Ld15UD8mhguNUumjlwUq-lf58Xg/exec';
    
    let lastMessagesJson = '';
    let messagesCache = [];
    let isSending = false;

    // Load username from local storage for convenience
    userInput.value = localStorage.getItem('chat_user') || '';

    const requestMessages = () => new Promise((resolve, reject) => {
        const callbackName = `sheetChatCallback_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const script = document.createElement('script');
        const url = new URL(GOOGLE_SCRIPT_URL);
        let timeoutId;

        const cleanup = () => {
            clearTimeout(timeoutId);
            delete window[callbackName];
            script.remove();
        };

        window[callbackName] = (data) => {
            cleanup();
            resolve(data);
        };
        script.onerror = () => {
            cleanup();
            reject(new Error('Unable to load messages from Google Apps Script'));
        };
        timeoutId = setTimeout(() => {
            cleanup();
            reject(new Error('Google Apps Script request timed out'));
        }, 10000);

        url.searchParams.set('callback', callbackName);
        script.src = url.toString();
        document.head.appendChild(script);
    });

    const fetchMessages = async () => {
        if (!GOOGLE_SCRIPT_URL || GOOGLE_SCRIPT_URL.includes('YOUR_DEPLOYED_WEB_APP_URL')) {
            status.textContent = 'URL not set';
            status.style.color = '#ff4d4d';
            return;
        }

        try {
            const data = await requestMessages();
            if (data.error) {
                throw new Error(data.error);
            }
            const messages = Array.isArray(data) ? data : data.messages;
            if (!Array.isArray(messages)) {
                throw new Error('Unexpected server response');
            }
            
            const messagesJson = JSON.stringify(messages);
            if (messagesJson !== lastMessagesJson) {
                messagesCache = messages;
                renderMessages(messages);
                lastMessagesJson = messagesJson;
            }
            status.textContent = 'Live';
            status.style.color = '#fff';
        } catch (error) {
            console.error('Fetch error:', error);
            status.textContent = 'Offline';
            status.style.color = '#ff4d4d';
        }
    };

    const renderMessages = (messages) => {
        messageBox.innerHTML = '';
        messages.forEach(msg => {
            const div = document.createElement('div');
            const user = String(msg.user ?? 'Unknown');
            const text = String(msg.text ?? '');
            const timestamp = String(msg.timestamp ?? '');
            const isMe = user === userInput.value.trim();
            div.className = `message ${isMe ? 'sent' : 'received'}`;

            const meta = document.createElement('span');
            meta.className = 'meta';
            meta.textContent = `${user}${timestamp ? ` • ${timestamp}` : ''}`;

            const messageText = document.createElement('div');
            messageText.className = 'text';
            messageText.textContent = text;

            div.append(meta, messageText);
            messageBox.appendChild(div);
        });
        // Scroll to bottom
        messageBox.scrollTop = messageBox.scrollHeight;
    };

    const sendMessage = async () => {
        const user = userInput.value.trim();
        const text = messageInput.value.trim();

        if (isSending) {
            return;
        }

        if (!user || !text) {
            alert('Please enter both name and message');
            return;
        }

        if (!GOOGLE_SCRIPT_URL || GOOGLE_SCRIPT_URL.includes('YOUR_DEPLOYED_WEB_APP_URL')) {
            alert('Set your Google Script URL in script.js');
            return;
        }

        // Save username for next time
        localStorage.setItem('chat_user', user);

        isSending = true;
        sendBtn.disabled = true;
        messageInput.value = '';

        try {
            await fetch(GOOGLE_SCRIPT_URL, {
                method: 'POST',
                mode: 'no-cors',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ user, text })
            });
            await fetchMessages();
            setTimeout(fetchMessages, 1000);
        } catch (error) {
            console.error('Send error:', error);
            messageInput.value = text;
            status.textContent = 'Send failed';
            status.style.color = '#ff4d4d';
        } finally {
            isSending = false;
            sendBtn.disabled = false;
        }
    };

    sendBtn.addEventListener('click', sendMessage);
    messageInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            sendMessage();
        }
    });
    userInput.addEventListener('input', () => {
        if (messagesCache.length) {
            renderMessages(messagesCache);
        }
    });

    // Initial fetch and polling every 3 seconds
    fetchMessages();
    setInterval(fetchMessages, 3000);
});
