import './styles/App.css'
import { Routes, Route } from 'react-router-dom'

import MainLayout from './layouts/MainLayout.jsx';

import Home from './pages/Home/Home.jsx'
import FAQ from './pages/FAQ/FAQ.jsx'
import Plans from './pages/Plans/Plans.jsx'
import Sources from './pages/Sources/Sources.jsx'
import About from './pages/About/About.jsx'
import Chat from './pages/Chat/Chat.jsx'
import Login from './pages/Login/Login.jsx'
import Register from './pages/Register/Register.jsx'
import Profile from './pages/Profile/Profile.jsx'
import VerifyEmail from "./pages/VerifyEmail/VerifyEmail.jsx";
import Admin from "./pages/Admin/Admin.jsx";
import ForgotPassword from "./pages/ForgotPassword/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword/ResetPassword.jsx";
import PrivacyPolicy from "./pages/PrivacyPolicy/PrivacyPolicy.jsx";

function App() {
    return (
        <Routes>
            <Route path="verify-email/:token" element={<VerifyEmail />} />
            <Route path="reset-password/:token" element={<ResetPassword />} />

            <Route element={<MainLayout />}>
                <Route index element={<Home />} />
                <Route path="faq" element={<FAQ />} />
                <Route path="plans" element={<Plans />} />
                <Route path="sources" element={<Sources />} />
                <Route path="aboutus" element={<About />} />
                <Route path="chat" element={<Chat />} />
                <Route path="login" element={<Login />} />
                <Route path="register" element={<Register />} />
                <Route path="profile" element={<Profile />} />
                <Route path="admin" element={<Admin />} />
                <Route path="forgot-password" element={<ForgotPassword />} />
                <Route path="privacy-policy" element={<PrivacyPolicy />} />
            </Route>
        </Routes>
    )
}

export default App
