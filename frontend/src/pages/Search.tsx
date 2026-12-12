import { useState } from 'react'
import axios from 'axios';
import { useParams } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import TopNav from '../components/TopNav';
import { rootURL } from '../config';

const MessageComponent = ({ sender, message }: { sender: string, message: string }) => {
    return (
        <div className={`w-full flex ${sender === 'user' && 'justify-end'}`}>
            <div className={`text-left max-w-[70%] p-3 rounded-md break-words ${sender === 'user' ? 'bg-blue-100' : 'bg-slate-200'}`}>
                {message}
            </div>
        </div>
    )
}

export default function Search() {
    const [messages, setMessages] = useState([{ sender: 'chatbot', message: 'What questions about movies, users, and posts do you have?' }]);
    const [input, setInput] = useState<string>('');
    const { username } = useParams();
    const navigate = useNavigate();

    const sendMessage = async () => {
        try {
            setMessages(prev => [...prev, { sender: 'user', message: input }]);

            const response = await axios.post(rootURL + '/' + username + '/chatbot', {
                username: username,
                question: input
            }, { withCredentials: true })
            setMessages(prev => [...prev, { sender: 'chatbot', message: response.data.message }])
        } catch (error) {
            setMessages(prev => [...prev, { sender: 'chatbot', message: 'Sorry, there was an issue. Please try again.' }])
        }
    }

    return (
        <div className='w-screen h-screen flex flex-col items-center'>
            <TopNav username={username} navigate={navigate} />

            <div className='font-bold text-3xl'>chatbot T-T</div>
            <div className='h-[40rem] w-[30rem] bg-slate-100 p-3'>
                <div className='h-[90%] overflow-scroll'>
                    <div className='space-y-2'>
                        {messages.map((msg, i) => {
                            return (
                                <MessageComponent key={i} sender={msg.sender} message={msg.message} />
                            )
                        })}
                    </div>
                </div>
                <div className='w-full flex space-x-2'>
                    <input className='w-full outline-none border-none px-3 py-1 rounded-md'
                        placeholder='Ask something!'
                        onChange={e => setInput(e.target.value)}
                        value={input}
                        onKeyDown={e => {
                            if (e.key === 'Enter') {
                                sendMessage();
                                setInput('');
                            }
                        }} />
                    <button className='outline-none px-3 py-1 rounded-md text-bold bg-indigo-600 text-white'
                        onClick={() => {
                            sendMessage();
                            setInput('');
                        }}>Send</button>
                </div>
            </div>
        </div>
    )
}
