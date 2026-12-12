import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import PostComponent from '../components/PostComponent'
import CreatePostComponent from '../components/CreatePostComponent';
import { useNavigate } from 'react-router-dom';
import TopNav from '../components/TopNav';
import { rootURL } from '../config';

export default function Home() {

  const { username } = useParams();
  const [posts, setPosts] = useState([]);
  const navigate = useNavigate();

  const fetchData = async () => {
    try {
      const response = await axios.get(`${rootURL}/${username}/feed`, { withCredentials: true });
      setPosts(response.data.results);
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className='w-screen h-screen'>
      <TopNav username={username} navigate={navigate} />

      <div className='h-full w-full mx-auto max-w-[1800px] flex flex-col items-center space-y-4'>
        <CreatePostComponent updatePosts={fetchData} />
        {
          posts.map((p, index) =>
            <PostComponent
              title={p['title']}
              user={p['username']}
              description={p['content']}
              timePosted={p['time_posted']}
              postId={p['post_id']}
              key={`${p['source']}-${p['post_id'] ?? p['external_id']}-${index}`}
              image={p['image']}
              username={username}
            />
          )
        }
      </div>
    </div>
  )
}
