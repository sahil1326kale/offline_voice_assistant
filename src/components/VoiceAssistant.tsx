import { useState, useRef, useCallback, useEffect } from "react";
import { useMutation, useQuery, useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";

interface Metrics {
  sttTime: number;
  apiLatency: number;
  ttsTime: number;
  totalTime: number;
}

interface ConversationEntry {
  transcript: string;
  response: string;
  metrics: Metrics;
  timestamp: number;
}

export function VoiceAssistant() {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentTranscript, setCurrentTranscript] = useState("");
  const [currentMetrics, setCurrentMetrics] = useState<Partial<Metrics>>({});
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const startTimeRef = useRef<number>(0);
  
  const processVoiceInput = useAction(api.voice.processVoiceInput);
  const saveConversation = useMutation(api.voice.saveConversation);
  const conversations = useQuery(api.voice.getConversations) || [];

  // Monitor online status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Initialize Speech Recognition
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      
      recognition.onstart = () => {
        setIsListening(true);
        startTimeRef.current = Date.now();
        setCurrentTranscript("");
        setCurrentMetrics({});
      };
      
      recognition.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interimTranscript += transcript;
          }
        }
        
        setCurrentTranscript(finalTranscript || interimTranscript);
        
        if (finalTranscript) {
          const sttTime = Date.now() - startTimeRef.current;
          setCurrentMetrics(prev => ({ ...prev, sttTime }));
          handleFinalTranscript(finalTranscript, sttTime);
        }
      };
      
      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        toast.error(`Speech recognition error: ${event.error}`);
        setIsListening(false);
      };
      
      recognition.onend = () => {
        setIsListening(false);
      };
      
      recognitionRef.current = recognition;
    } else {
      toast.error('Speech recognition not supported in this browser');
    }
  }, []);

  const handleFinalTranscript = async (transcript: string, sttTime: number) => {
    if (!transcript.trim()) return;
    
    setIsProcessing(true);
    const totalStartTime = Date.now();
    
    try {
      if (!isOnline) {
        toast.error('No internet connection. Cannot process request.');
        setIsProcessing(false);
        return;
      }

      // Process with OpenAI
      const result = await processVoiceInput({
        transcript: transcript.trim(),
        sttTime,
      });
      
      // Text-to-Speech
      const ttsStartTime = Date.now();
      await speakText(result.response);
      const ttsTime = Date.now() - ttsStartTime;
      
      const totalTime = Date.now() - totalStartTime;
      
      const metrics: Metrics = {
        sttTime,
        apiLatency: result.apiLatency,
        ttsTime,
        totalTime,
      };
      
      setCurrentMetrics(metrics);
      
      // Save conversation
      await saveConversation({
        transcript: transcript.trim(),
        response: result.response,
        metrics,
      });
      
      toast.success(`Response in ${(totalTime / 1000).toFixed(1)}s`);
      
    } catch (error) {
      console.error('Error processing voice input:', error);
      toast.error('Failed to process voice input');
    } finally {
      setIsProcessing(false);
    }
  };

  const speakText = (text: string): Promise<void> => {
    return new Promise((resolve) => {
      if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.1;
        utterance.pitch = 1;
        utterance.volume = 0.8;
        
        utterance.onend = () => resolve();
        utterance.onerror = () => resolve();
        
        speechSynthesis.speak(utterance);
      } else {
        resolve();
      }
    });
  };

  const startListening = useCallback(() => {
    if (recognitionRef.current && !isListening) {
      recognitionRef.current.start();
    }
  }, [isListening]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop();
    }
  }, [isListening]);

  const formatTime = (ms: number) => `${ms}ms`;

  return (
    <div className="space-y-6">
      {/* Status Bar */}
      <div className="bg-white rounded-lg p-4 shadow-sm border">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <div className={`flex items-center gap-2 ${isOnline ? 'text-green-600' : 'text-red-600'}`}>
              <div className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-red-500'}`}></div>
              {isOnline ? 'Online' : 'Offline'}
            </div>
            <div className={`flex items-center gap-2 ${isListening ? 'text-blue-600' : 'text-gray-400'}`}>
              <div className={`w-2 h-2 rounded-full ${isListening ? 'bg-blue-500 animate-pulse' : 'bg-gray-300'}`}></div>
              {isListening ? 'Listening' : 'Ready'}
            </div>
            <div className={`flex items-center gap-2 ${isProcessing ? 'text-orange-600' : 'text-gray-400'}`}>
              <div className={`w-2 h-2 rounded-full ${isProcessing ? 'bg-orange-500 animate-pulse' : 'bg-gray-300'}`}></div>
              {isProcessing ? 'Processing' : 'Idle'}
            </div>
          </div>
        </div>
        
        {/* Performance Metrics */}
        {Object.keys(currentMetrics).length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            {currentMetrics.sttTime && (
              <div className="text-center">
                <div className="text-gray-500">STT</div>
                <div className="font-mono text-blue-600">{formatTime(currentMetrics.sttTime)}</div>
              </div>
            )}
            {currentMetrics.apiLatency && (
              <div className="text-center">
                <div className="text-gray-500">API</div>
                <div className="font-mono text-green-600">{formatTime(currentMetrics.apiLatency)}</div>
              </div>
            )}
            {currentMetrics.ttsTime && (
              <div className="text-center">
                <div className="text-gray-500">TTS</div>
                <div className="font-mono text-purple-600">{formatTime(currentMetrics.ttsTime)}</div>
              </div>
            )}
            {currentMetrics.totalTime && (
              <div className="text-center">
                <div className="text-gray-500">Total</div>
                <div className="font-mono text-indigo-600 font-bold">{formatTime(currentMetrics.totalTime)}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Voice Controls */}
      <div className="text-center">
        <button
          onClick={isListening ? stopListening : startListening}
          disabled={isProcessing}
          className={`w-24 h-24 rounded-full text-white font-semibold text-lg shadow-lg transition-all duration-200 ${
            isListening
              ? 'bg-red-500 hover:bg-red-600 animate-pulse'
              : isProcessing
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-blue-500 hover:bg-blue-600 hover:scale-105'
          }`}
        >
          {isProcessing ? '⏳' : isListening ? '🛑' : '🎤'}
        </button>
        <p className="mt-4 text-gray-600">
          {isProcessing
            ? 'Processing your request...'
            : isListening
            ? 'Listening... Click to stop'
            : 'Click to start speaking'}
        </p>
        
        {currentTranscript && (
          <div className="mt-4 p-4 bg-blue-50 rounded-lg">
            <p className="text-blue-800 italic">"{currentTranscript}"</p>
          </div>
        )}
      </div>

      {/* Conversation History */}
      {conversations.length > 0 && (
        <div className="bg-white rounded-lg p-6 shadow-sm border">
          <h3 className="text-lg font-semibold mb-4 text-gray-800">Recent Conversations</h3>
          <div className="space-y-4 max-h-96 overflow-y-auto">
            {conversations.map((conv, index) => (
              <div key={index} className="border-l-4 border-indigo-200 pl-4 py-2">
                <div className="text-sm text-gray-500 mb-1">
                  {new Date(conv.timestamp).toLocaleTimeString()}
                  <span className="ml-2 font-mono text-xs">
                    {formatTime(conv.metrics.totalTime)} total
                  </span>
                </div>
                <div className="text-gray-700 mb-2">
                  <strong>You:</strong> {conv.transcript}
                </div>
                <div className="text-indigo-700">
                  <strong>Assistant:</strong> {conv.response}
                </div>
                <div className="text-xs text-gray-400 mt-2 grid grid-cols-4 gap-2">
                  <span>STT: {formatTime(conv.metrics.sttTime)}</span>
                  <span>API: {formatTime(conv.metrics.apiLatency)}</span>
                  <span>TTS: {formatTime(conv.metrics.ttsTime)}</span>
                  <span>Total: {formatTime(conv.metrics.totalTime)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
