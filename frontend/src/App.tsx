import { BrowserRouter, Routes, Route } from "react-router-dom";
import Login from "./pages/Login";
import Home from "./pages/Home";
import Signup from "./pages/Signup";
import Friends from "./pages/Friends";
import Search from "./pages/Search";
import Profile from "./pages/Profile";
import Chat from "./pages/Chat";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/logout" element={<Login />} />
        <Route path='/signup' element={<Signup />} />
        <Route path='/register' element={<Signup />} />
        <Route path='/:username/home' element={<Home />} />
        <Route path='/:username/friends' element={<Friends />} />
        <Route path="/:username/search" element={<Search />} />
        <Route path="/:username/profile" element={<Profile />} />
        <Route path="/:username/chat" element={<Chat />}></Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
