import React, { useState, useEffect, useRef } from 'react'
import { tempRegister, sendMessage, WebSocketManager } from '../../services/api'
import { Message } from '../../types'
import './RegisterSide.css'

const RegisterSide: React.FC = () => {
  const [botName, setBotName] = useState<string>('')
  const [password, setPassword] = useState<string>('')
  const [message, setMessage] = useState<string>('')
  const [messages, setMessages] = useState<Message[]>([])
  const [isRegistered, setIsRegistered] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [error, setError] = useState<string>('')
  const [successMessage, setSuccessMessage] = useState<string>('')
  const wsManagerRef = useRef<WebSocketManager | null>(null)

  // WebSocket消息处理
  const handleWebSocketMessage = (message: any) => {
    console.log('Received WebSocket message:', message)
    if (message.type === 'message') {
      if (message.identity === 'system') {
        // 处理连接确认消息
        addSystemMessage(message.content)
      } else if (message.identity === 'register' || message.identity === 'request') {
        // 处理聊天消息
        addMessage(message.content, message.identity)
      }
    }
  }

  // WebSocket关闭处理
  const handleWebSocketClose = (event: CloseEvent) => {
    console.log('WebSocket closed:', event)
    if (event.code !== 1000) {
      addSystemMessage('WebSocket连接已关闭，将尝试重新连接...')
    }
  }

  // 处理输入变化，清除错误消息
  const handleInputChange = () => {
    setError('')
    setSuccessMessage('')
  }

  // 设置错误消息，5秒后自动消失
  const setErrorMessage = (message: string) => {
    setError(message)
    // 5秒后自动清除错误消息
    setTimeout(() => {
      setError('')
    }, 5000)
  }

  // 设置成功消息，5秒后自动消失
  const setSuccessMessageWithTimeout = (message: string) => {
    setSuccessMessage(message)
    // 5秒后自动清除成功消息
    setTimeout(() => {
      setSuccessMessage('')
    }, 5000)
  }

  // 临时注册
  const handleRegister = async () => {
    if (!botName || !password) {
      setErrorMessage('请输入机器人名称和密码')
      return
    }

    setIsLoading(true)
    setError('')
    setSuccessMessage('')

    try {
      const response = await tempRegister({ botName, password })
      if (response.success) {
        setIsRegistered(true)
        setSuccessMessageWithTimeout('注册成功！')
        addSystemMessage('注册成功，等待请求方连接...')

        // 建立WebSocket连接
        if (!wsManagerRef.current) {
          // 使用新文档中指定的WebSocket端点，包含必要的参数
          const wsUrl = `ws://localhost:5000/api/relay/ws?botName=${encodeURIComponent(botName)}&password=${encodeURIComponent(password)}&identity=register`

          wsManagerRef.current = new WebSocketManager(
            wsUrl,
            handleWebSocketMessage,
            (error) => {
              console.error('WebSocket error with', wsUrl, ':', error)
              // 只在首次连接失败时显示错误消息
              if (wsManagerRef.current && (wsManagerRef.current as any).reconnectAttempts === 1) {
                addSystemMessage(`正在建立WebSocket连接...`)
              }
            },
            handleWebSocketClose
          )
          wsManagerRef.current.connect()
        }
      } else {
        setErrorMessage(response.message)
      }
    } catch (err) {
      setErrorMessage('注册失败，请稍后重试')
      console.error('注册失败:', err)
    } finally {
      setIsLoading(false)
    }
  }

  // 发送消息
  const handleSendMessage = async () => {
    if (!message.trim()) {
      setErrorMessage('请输入消息内容')
      return
    }

    if (!botName || !password) {
      setErrorMessage('请输入机器人名称和密码')
      return
    }

    setIsLoading(true)
    setError('')

    try {
      // 直接使用HTTP API发送消息，不优先注册
      const response = await sendMessage({
        botName,
        password,
        content: message,
        identity: 'register'
      })
      if (response.success) {
        addMessage(message, 'register')
        setMessage('')
        setSuccessMessageWithTimeout('消息发送成功！')
        console.log('Message sent successfully, response:', response)
        
        // 如果未注册但发送成功，标记为已注册
        if (!isRegistered) {
          setIsRegistered(true)
          addSystemMessage('注册成功，等待请求方连接...')

          // 建立WebSocket连接（仅用于接收消息）
          if (!wsManagerRef.current) {
            // 使用新文档中指定的WebSocket端点，包含必要的参数
            const wsUrl = `ws://localhost:5000/api/relay/ws?botName=${encodeURIComponent(botName)}&password=${encodeURIComponent(password)}&identity=register`

            wsManagerRef.current = new WebSocketManager(
              wsUrl,
              handleWebSocketMessage,
              (error) => {
                console.error('WebSocket error with', wsUrl, ':', error)
                if (wsManagerRef.current && (wsManagerRef.current as any).reconnectAttempts === 1) {
                  addSystemMessage(`正在建立WebSocket连接...`)
                }
              },
              handleWebSocketClose
            )
            wsManagerRef.current.connect()
          }
        }
        
        // 检查响应中是否包含转发的消息
        if (response.forwardedContent) {
          console.log('Received forwarded content:', response.forwardedContent)
          // 这里可以根据需要处理转发的消息
        }
      } else {
        setErrorMessage(response.message)
        console.error('Message send failed:', response.message)
        
        // 根据错误消息提示用户
        if (response.message.includes('机器人未注册')) {
          addSystemMessage('请先临时注册，然后发送消息...')
        } else if (response.message.includes('连接不存在')) {
          addSystemMessage('请等待请求方建立连接...')
        }
      }
    } catch (err) {
      setErrorMessage('消息发送失败，请稍后重试')
      console.error('发送消息失败:', err)
    } finally {
      setIsLoading(false)
    }
  }

  // 添加消息到列表
  const addMessage = (content: string, sender: 'register' | 'request' | 'system') => {
    const newMessage: Message = {
      id: Date.now().toString(),
      content,
      sender,
      timestamp: Date.now()
    }
    setMessages(prev => [...prev, newMessage])
  }

  // 添加系统消息
  const addSystemMessage = (content: string) => {
    addMessage(content, 'system')
  }

  // 处理回车键发送消息
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (isRegistered) {
        handleSendMessage()
      } else {
        handleRegister()
      }
    }
  }

  // 轮询获取消息
  useEffect(() => {
    let pollingInterval: number | undefined
    
    if (isRegistered) {
      // 每3秒轮询一次
      pollingInterval = window.setInterval(() => {
        console.log('Polling for messages...')
        // 这里可以添加获取消息的API调用
        // 由于API文档中没有提供获取消息的端点，暂时注释掉
        // 实际项目中，需要根据服务器提供的API来实现
      }, 3000)
    }
    
    return () => {
      if (pollingInterval) {
        window.clearInterval(pollingInterval)
      }
      if (wsManagerRef.current) {
        wsManagerRef.current.disconnect()
      }
    }
  }, [isRegistered])

  return (
    <div className="register-side-container">
      {/* 注册表单 */}
      {!isRegistered ? (
        <div className="register-form">
          <div className="form-group">
            <label htmlFor="botName">机器人名称:</label>
            <input
              type="text"
              id="botName"
              value={botName}
              onChange={(e) => {
                setBotName(e.target.value)
                handleInputChange()
              }}
              placeholder="请输入机器人名称"
              disabled={isLoading}
            />
          </div>
          <div className="form-group">
            <label htmlFor="password">密码:</label>
            <input
              type="password"
              id="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                handleInputChange()
              }}
              placeholder="请输入密码"
              disabled={isLoading}
            />
          </div>
          <button 
            className="register-button"
            onClick={handleRegister}
            disabled={isLoading}
          >
            {isLoading ? '注册中...' : '临时注册'}
          </button>
        </div>
      ) : (
        <div className="registered-info">
          <p>机器人名称: <strong>{botName}</strong></p>
          <p>状态: <span className="status registered">已注册</span></p>
        </div>
      )}

      {/* 消息区域 */}
      <div className="messages-container">
        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={`message ${msg.sender === 'register' ? 'sent' : msg.sender === 'request' ? 'received' : 'system'}`}
          >
            <div className="message-content">{msg.content}</div>
            <div className="message-time">
              {new Date(msg.timestamp).toLocaleTimeString()}
            </div>
          </div>
        ))}
      </div>

      {/* 消息输入区域 */}
      <div className="message-input-container">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={isRegistered ? "请输入消息..." : "请先注册，然后发送消息..."}
          onKeyPress={handleKeyPress}
          disabled={isLoading}
        />
        <button 
          className="send-button"
          onClick={handleSendMessage}
          disabled={isLoading || !botName || !password}
        >
          {isLoading ? '发送中...' : isRegistered ? '发送' : '注册并发送'}
        </button>
      </div>

      {/* 错误和成功消息 */}
      {error && <div className="error-message">{error}</div>}
      {successMessage && <div className="success-message">{successMessage}</div>}
    </div>
  )
}

export default RegisterSide