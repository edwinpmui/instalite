import axios from 'axios';
import { rootURL } from '../config';

const PAGES = [
    { label: 'Home', path: 'home' },
    { label: 'Profile', path: 'profile' },
    { label: 'Friends', path: 'friends' },
    { label: 'Chat', path: 'chat' },
    { label: 'Search', path: 'search' },
];

const buttonStyle = 'px-2 py-2 rounded-md bg-gray-500 outline-none text-white';

const TopNav = ({ username, navigate }) => {
    const logout = async () => {
        await axios.post(`${rootURL}/logout`, {}, { withCredentials: true });
        navigate('/logout');
    };

    return (
        <div className='w-full h-16 bg-slate-50 flex justify-center mb-2'>
            <div className='text-2xl max-w-[1800px] w-full flex items-center gap-1.5'>
                InstaLite - when is the final?
                {PAGES.map(({ label, path }) => (
                    <button
                        key={path}
                        type="button"
                        className={buttonStyle}
                        onClick={() => navigate(`/${username}/${path}`)}
                    >
                        {label}
                    </button>
                ))}
                <button type="button" className={buttonStyle} onClick={logout}>
                    Logout
                </button>
            </div>
        </div>
    );
};

export default TopNav;
