import './App.css'
import RegisterSide from './components/RegisterSide/RegisterSide'
import RequestSide from './components/RequestSide/RequestSide'

function App() {
  return (
    <div className="App">
      <h1>Chat Relay</h1>
      <div className="chat-container">
        <div className="chat-side register-side">
          <h2>注册方</h2>
          <RegisterSide />
        </div>
        <div className="chat-side request-side">
          <h2>请求方</h2>
          <RequestSide />
        </div>
      </div>
    </div>
  )
}

export default App