import { useState, useEffect } from 'react'
import './styles/App.css'
import Home from './pages/Home/Home.jsx'

function App() {
  const [text, setText] = useState('Loading...')

  useEffect(() => {
    fetch('http://localhost:3000/')
      .then(res => res.text())
      .then(data => setText(data))
      .catch(err => setText('Error: ' + err.message))
  }, [])

  return <Home />;
}

export default App
