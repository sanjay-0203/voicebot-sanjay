// Voice Bot Application
class VoiceBot {
    constructor() {
        this.apiKey = localStorage.getItem('openai_api_key') || '';
        this.recognition = null;
        this.synthesis = window.speechSynthesis;
        this.isListening = false;
        this.conversationHistory = [];
        
        this.init();
    }

    init() {
        this.checkApiKey();
        this.setupEventListeners();
        this.checkBrowserSupport();
        this.checkInternetConnection();
        this.initSpeechRecognition();
    }

    checkApiKey() {
        if (this.apiKey) {
            document.getElementById('apiSection').style.display = 'none';
            document.getElementById('chatSection').style.display = 'flex';
        } else {
            document.getElementById('apiSection').style.display = 'flex';
            document.getElementById('chatSection').style.display = 'none';
        }
    }

    setupEventListeners() {
        // API Key Save
        document.getElementById('saveApiKey').addEventListener('click', () => this.saveApiKey());
        document.getElementById('apiKeyInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.saveApiKey();
        });

        // Microphone Button
        document.getElementById('micButton').addEventListener('click', () => this.toggleListening());

        // Settings Button
        document.getElementById('settingsBtn').addEventListener('click', () => this.showSettings());

        // Retry Button
        document.getElementById('retryBtn').addEventListener('click', () => this.hideError());

        // Online/Offline Detection
        window.addEventListener('online', () => this.updateConnectionStatus(true));
        window.addEventListener('offline', () => this.updateConnectionStatus(false));
    }

    saveApiKey() {
        const input = document.getElementById('apiKeyInput');
        const key = input.value.trim();

        if (!key) {
            this.showNotification('Please enter an API key', 'error');
            return;
        }

        if (!key.startsWith('sk-')) {
            this.showNotification('Invalid API key format. Should start with "sk-"', 'error');
            return;
        }

        localStorage.setItem('openai_api_key', key);
        this.apiKey = key;
        this.showNotification('API key saved successfully!', 'success');
        
        setTimeout(() => {
            document.getElementById('apiSection').style.display = 'none';
            document.getElementById('chatSection').style.display = 'flex';
        }, 1000);
    }

    showSettings() {
        const confirmChange = confirm('Do you want to change your API key?');
        if (confirmChange) {
            localStorage.removeItem('openai_api_key');
            this.apiKey = '';
            document.getElementById('chatSection').style.display = 'none';
            document.getElementById('apiSection').style.display = 'flex';
            document.getElementById('apiKeyInput').value = '';
        }
    }

    checkBrowserSupport() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        
        if (!SpeechRecognition) {
            this.showError(
                'Browser Not Supported',
                'Your browser doesn\'t support speech recognition. Please use Chrome, Edge, or Safari.'
            );
            return false;
        }

        if (!window.speechSynthesis) {
            this.showError(
                'Browser Not Supported',
                'Your browser doesn\'t support speech synthesis. Please use a modern browser.'
            );
            return false;
        }

        return true;
    }

    initSpeechRecognition() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        
        if (!SpeechRecognition) return;

        this.recognition = new SpeechRecognition();
        this.recognition.continuous = false;
        this.recognition.interimResults = false;
        this.recognition.lang = 'en-US';

        this.recognition.onstart = () => {
            this.isListening = true;
            this.updateMicButton();
            document.getElementById('listeningIndicator').style.display = 'flex';
        };

        this.recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            this.handleUserInput(transcript);
        };

        this.recognition.onerror = (event) => {
            console.error('Speech recognition error:', event.error);
            
            let errorMessage = 'Speech recognition error. Please try again.';
            
            if (event.error === 'no-speech') {
                errorMessage = 'No speech detected. Please try again.';
            } else if (event.error === 'network') {
                this.showError(
                    'Network Error',
                    'You are not connected to the internet. Please check your connection and try again.'
                );
                return;
            } else if (event.error === 'not-allowed') {
                errorMessage = 'Microphone access denied. Please allow microphone access in your browser settings.';
            }
            
            this.showNotification(errorMessage, 'error');
            this.stopListening();
        };

        this.recognition.onend = () => {
            this.stopListening();
        };
    }

    toggleListening() {
        if (!this.checkInternetConnection()) {
            this.showError(
                'No Internet Connection',
                'You are not connected to the internet. Please check your connection and try again.'
            );
            return;
        }

        if (this.isListening) {
            this.recognition.stop();
        } else {
            try {
                this.recognition.start();
            } catch (error) {
                console.error('Error starting recognition:', error);
                this.showNotification('Could not start microphone. Please try again.', 'error');
            }
        }
    }

    stopListening() {
        this.isListening = false;
        this.updateMicButton();
        document.getElementById('listeningIndicator').style.display = 'none';
    }

    updateMicButton() {
        const button = document.getElementById('micButton');
        const text = button.querySelector('.mic-text');
        
        if (this.isListening) {
            button.classList.add('listening');
            text.textContent = 'Listening...';
        } else {
            button.classList.remove('listening');
            text.textContent = 'Click to Speak';
        }
    }

    async handleUserInput(text) {
        this.addMessage(text, 'user');
        this.updateStatus('Thinking...', 'warning');

        if (!this.checkInternetConnection()) {
            this.showError(
                'No Internet Connection',
                'You are not connected to the internet. Please check your connection and try again.'
            );
            this.updateStatus('Ready', 'success');
            return;
        }

        try {
            const response = await this.getAIResponse(text);
            this.addMessage(response, 'bot');
            this.speak(response);
            this.updateStatus('Ready', 'success');
        } catch (error) {
            console.error('Error getting AI response:', error);
            
            let errorMessage = 'Sorry, I encountered an error. Please try again.';
            
            if (error.message.includes('network') || error.message.includes('fetch')) {
                this.showError(
                    'Network Error',
                    'You are not connected to the internet. Please check your connection and try again.'
                );
            } else if (error.message.includes('401')) {
                errorMessage = 'Invalid API key. Please check your API key in settings.';
                this.showNotification(errorMessage, 'error');
            } else if (error.message.includes('429')) {
                errorMessage = 'Rate limit exceeded. Please try again in a moment.';
                this.showNotification(errorMessage, 'error');
            } else {
                this.showNotification(errorMessage, 'error');
            }
            
            this.updateStatus('Ready', 'success');
        }
    }

    async getAIResponse(userMessage) {
        if (!this.checkInternetConnection()) {
            throw new Error('No internet connection');
        }

        // Add system message for context
        const messages = [
            {
                role: 'system',
                content: `You are Sanjay Halle's personal voice assistant. Answer questions about Sanjay in first person, as if you ARE Sanjay. Be conversational, authentic, and personable. Keep responses concise (2-4 sentences) since they will be spoken aloud. 

When asked about:
- Life story: Share your journey, background, and key experiences
- Superpower: Highlight your strongest skill or unique ability
- Growth areas: Discuss areas where you want to improve or learn
- Misconceptions: Address what people might misunderstand about you
- Pushing boundaries: Explain how you challenge yourself and grow

Be genuine, thoughtful, and engaging in your responses.`
            },
            ...this.conversationHistory,
            { role: 'user', content: userMessage }
        ];

        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.apiKey}`
            },
            body: JSON.stringify({
                model: 'gpt-4',
                messages: messages,
                max_tokens: 200,
                temperature: 0.7
            })
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(`API Error: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
        }

        const data = await response.json();
        const assistantMessage = data.choices[0].message.content;

        // Update conversation history
        this.conversationHistory.push(
            { role: 'user', content: userMessage },
            { role: 'assistant', content: assistantMessage }
        );

        // Keep only last 10 messages to avoid token limits
        if (this.conversationHistory.length > 10) {
            this.conversationHistory = this.conversationHistory.slice(-10);
        }

        return assistantMessage;
    }

    speak(text) {
        // Cancel any ongoing speech
        this.synthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.9;
        utterance.pitch = 1;
        utterance.volume = 1;

        // Try to use a natural-sounding voice
        const voices = this.synthesis.getVoices();
        const preferredVoice = voices.find(voice => 
            voice.name.includes('Google') || 
            voice.name.includes('Natural') ||
            voice.name.includes('Enhanced')
        );
        
        if (preferredVoice) {
            utterance.voice = preferredVoice;
        }

        this.synthesis.speak(utterance);
    }

    addMessage(text, sender) {
        const messagesContainer = document.getElementById('chatMessages');
        
        // Remove welcome message if it exists
        const welcomeMessage = messagesContainer.querySelector('.welcome-message');
        if (welcomeMessage) {
            welcomeMessage.remove();
        }

        const messageDiv = document.createElement('div');
        messageDiv.className = `message message-${sender}`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.textContent = text;
        
        messageDiv.appendChild(contentDiv);
        messagesContainer.appendChild(messageDiv);
        
        // Scroll to bottom
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    updateStatus(text, type = 'success') {
        const statusText = document.getElementById('statusText');
        const statusDot = document.getElementById('statusDot');
        
        statusText.textContent = text;
        statusDot.className = 'status-dot';
        
        if (type === 'error') {
            statusDot.classList.add('error');
        } else if (type === 'warning') {
            statusDot.classList.add('warning');
        }
    }

    showNotification(message, type = 'info') {
        // Create a simple toast notification
        const toast = document.createElement('div');
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 16px 24px;
            background: ${type === 'error' ? '#ef4444' : type === 'success' ? '#10b981' : '#6366f1'};
            color: white;
            border-radius: 12px;
            box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
            z-index: 1001;
            animation: slideIn 0.3s ease;
            font-weight: 500;
        `;
        toast.textContent = message;
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    showError(title, message) {
        document.getElementById('errorTitle').textContent = title;
        document.getElementById('errorMessage').textContent = message;
        document.getElementById('errorOverlay').style.display = 'flex';
    }

    hideError() {
        document.getElementById('errorOverlay').style.display = 'none';
        this.checkInternetConnection();
    }

    checkInternetConnection() {
        const isOnline = navigator.onLine;
        this.updateConnectionStatus(isOnline);
        return isOnline;
    }

    updateConnectionStatus(isOnline) {
        if (!isOnline) {
            this.updateStatus('Offline', 'error');
            this.showError(
                'No Internet Connection',
                'You are not connected to the internet. Please check your connection and try again.'
            );
        } else {
            this.updateStatus('Ready', 'success');
            this.hideError();
        }
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new VoiceBot();
});

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            opacity: 0;
            transform: translateX(100px);
        }
        to {
            opacity: 1;
            transform: translateX(0);
        }
    }
    
    @keyframes slideOut {
        from {
            opacity: 1;
            transform: translateX(0);
        }
        to {
            opacity: 0;
            transform: translateX(100px);
        }
    }
`;
document.head.appendChild(style);
