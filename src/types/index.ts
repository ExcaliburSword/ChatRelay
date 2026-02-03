// API请求参数类型
export interface TempRegisterRequest {
  botName: string;
  password: string;
}

export interface EstablishConnectionRequest {
  botName: string;
  password: string;
}

export interface SendMessageRequest {
  botName: string;
  password: string;
  content: string;
  identity: '注册方' | '请求方' | 'register' | 'request';
}

// API响应类型
export interface TempRegisterResponse {
  success: boolean;
  message: string;
  clientId: string;
}

export interface EstablishConnectionResponse {
  success: boolean;
  message: string;
  clientId: string;
}

export interface SendMessageResponse {
  success: boolean;
  message: string;
  forwardedContent: string;
  clientId?: string;
}

// 消息类型
export interface Message {
  id: string;
  content: string;
  sender: 'register' | 'request' | 'system';
  timestamp: number;
}

// 连接状态类型
export interface ConnectionState {
  isConnected: boolean;
  clientId: string;
  botName: string;
  password: string;
}