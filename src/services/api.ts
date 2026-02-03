import axios from 'axios';
import {
  TempRegisterRequest,
  TempRegisterResponse,
  EstablishConnectionRequest,
  EstablishConnectionResponse,
  SendMessageRequest,
  SendMessageResponse
} from '../types';

// API基础URL
const API_BASE_URL = 'http://localhost:5000/api/relay';

// 创建axios实例
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// 临时注册API
export const tempRegister = async (data: TempRegisterRequest): Promise<TempRegisterResponse> => {
  const response = await apiClient.post<TempRegisterResponse>('/temp-register', data);
  return response.data;
};

// 建立连接API
export const establishConnection = async (data: EstablishConnectionRequest): Promise<EstablishConnectionResponse> => {
  const response = await apiClient.post<EstablishConnectionResponse>('/establish-connection', data);
  return response.data;
};

// 发送消息API
export const sendMessage = async (data: SendMessageRequest): Promise<SendMessageResponse> => {
  const response = await apiClient.post<SendMessageResponse>('/send-message', data);
  return response.data;
};

// WebSocket连接管理
export class WebSocketManager {
  private ws: WebSocket | null = null;
  private messageHandler: ((message: any) => void) | null = null;
  private errorHandler: ((error: Event) => void) | null = null;
  private closeHandler: ((event: CloseEvent) => void) | null = null;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 10;
  private reconnectDelay: number = 2000;
  private reconnectTimeout: number | null = null;
  private isConnecting: boolean = false;

  constructor(
    private url: string,
    messageHandler?: (message: any) => void,
    errorHandler?: (error: Event) => void,
    closeHandler?: (event: CloseEvent) => void
  ) {
    if (messageHandler) {
      this.messageHandler = messageHandler;
    }
    if (errorHandler) {
      this.errorHandler = errorHandler;
    }
    if (closeHandler) {
      this.closeHandler = closeHandler;
    }
  }

  connect(): void {
    // 避免重复连接
    if (this.isConnecting || this.isConnected()) {
      return;
    }

    this.isConnecting = true;

    try {
      console.log('Attempting to connect to WebSocket:', this.url);
      this.ws = new WebSocket(this.url);
      
      this.ws.onopen = () => {
        console.log('WebSocket connected successfully');
        this.reconnectAttempts = 0;
        this.isConnecting = false;
      };
      
      this.ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          console.log('Received WebSocket message:', message);
          
          // 处理不同类型的消息
          switch (message.type) {
            case 'connect':
              console.log('Connection confirmed:', message.message);
              // 通知客户端组件连接成功
              if (this.messageHandler) {
                this.messageHandler({ type: 'connect', message: message.message });
              }
              break;
            case 'message':
              // 直接传递原始消息格式，不进行转换
              // 前端组件期望的格式是 {type: 'message', content: '...', identity: '...'}
              if (this.messageHandler) {
                this.messageHandler(message);
              }
              break;
            case 'error':
              console.error('WebSocket error message:', message.message);
              // 通知客户端组件错误消息
              if (this.messageHandler) {
                this.messageHandler({ type: 'error', message: message.message });
              }
              break;
            case 'ping':
              // 发送心跳响应
              this.send({ type: 'pong', timestamp: new Date().toISOString() });
              break;
            default:
              console.log('Unknown message type:', message.type);
              if (this.messageHandler) {
                this.messageHandler(message);
              }
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };
      
      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.isConnecting = false;
        // 只有在连接状态不是OPEN时才调用错误处理器
        // 避免在连接成功后仍然显示错误消息
        if (this.errorHandler && (!this.ws || this.ws.readyState !== WebSocket.OPEN)) {
          this.errorHandler(error);
        }
      };
      
      this.ws.onclose = (event) => {
        console.log('WebSocket closed:', event.code, event.reason);
        this.isConnecting = false;
        if (this.closeHandler) {
          this.closeHandler(event);
        }
        
        // 尝试重连，排除手动关闭的情况
        if (event.code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.reconnectAttempts++;
          // 指数退避重连
          const delay = this.reconnectDelay * Math.pow(1.5, this.reconnectAttempts - 1);
          console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts}) in ${Math.round(delay)}ms...`);
          
          // 清除之前的重连超时
          if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
          }
          
          this.reconnectTimeout = setTimeout(() => {
            this.connect();
          }, delay);
        } else if (this.reconnectAttempts >= this.maxReconnectAttempts) {
          console.error('Max reconnect attempts reached, stopping reconnection');
        }
      };
    } catch (error) {
      console.error('Error connecting to WebSocket:', error);
      this.isConnecting = false;
      
      // 尝试重连
      if (this.reconnectAttempts < this.maxReconnectAttempts) {
        this.reconnectAttempts++;
        const delay = this.reconnectDelay * Math.pow(1.5, this.reconnectAttempts - 1);
        console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts}) in ${Math.round(delay)}ms...`);
        
        if (this.reconnectTimeout) {
          clearTimeout(this.reconnectTimeout);
        }
        
        this.reconnectTimeout = setTimeout(() => {
          this.connect();
        }, delay);
      }
    }
  }

  disconnect(): void {
    // 清除重连超时
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    
    if (this.ws) {
      this.ws.close(1000, 'Manual disconnect');
      this.ws = null;
    }
    
    this.isConnecting = false;
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  send(data: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      // 确保消息格式符合新文档要求
      const messageToSend = {
        type: 'message',
        content: data.content
      };
      this.ws.send(JSON.stringify(messageToSend));
    } else {
      console.error('WebSocket not connected');
      // 尝试重新连接
      if (!this.isConnecting) {
        this.connect();
      }
    }
  }

  // 重置重连计数器
  resetReconnectAttempts(): void {
    this.reconnectAttempts = 0;
  }

  // 更新消息处理器
  setMessageHandler(handler: (message: any) => void): void {
    this.messageHandler = handler;
  }

  // 更新错误处理器
  setErrorHandler(handler: (error: Event) => void): void {
    this.errorHandler = handler;
  }

  // 更新关闭处理器
  setCloseHandler(handler: (event: CloseEvent) => void): void {
    this.closeHandler = handler;
  }
}

export default {
  tempRegister,
  establishConnection,
  sendMessage,
  WebSocketManager
};