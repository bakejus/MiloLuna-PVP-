import { useState, useEffect } from 'react'
import './App.css'

function App() {
  const [text, setText] = useState('Loading...')

  useEffect(() => {
    fetch('http://localhost:3000/')
      .then(res => res.text())
      .then(data => setText(data))
      .catch(err => setText('Error: ' + err.message))
  }, [])

  return (
    <>
      <h1>Backend Response</h1>
      <div className="response-box">
        <pre>{text}</pre>
      </div>
    </>
  )
}

export default App
