import { useState, useEffect } from 'react';
import axios from 'axios';
import CommentThread from './CommentThread';
import { rootURL, uploadsURL } from '../config';

export default function PostComponent({
  title,
  user,
  description,
  timePosted,
  postId,
  username,
  image
}: {
  title: string,
  user: string,
  description: string,
  timePosted: string,
  postId: number | null,
  username,
  image?: string
}) {

  const [comments, setComments] = useState([]);
  const [likes, setLikes] = useState(0);
  const [liked, setLiked] = useState(false);
  const [newComment, setNewComment] = useState('');

  const fetchComments = async () => {
    try {
      const response = await axios.get(`${rootURL}/${username}/comments/${postId}`, { withCredentials: true });
      setComments(response.data.results);
    } catch (err) {
      console.error('Error fetching comments:', err);
    }
  };

  const fetchLikes = async () => {
    try {
      const response = await axios.get(`${rootURL}/${username}/likes/${postId}`, { withCredentials: true });
      setLikes(response.data.count);
      setLiked(response.data.users.includes(username));
    } catch (err) {
      console.error('Error fetching likes:', err);
    }
  };

  const handleLike = async () => {
    try {
      if (liked) {
        await axios.post(`${rootURL}/${username}/unlikePost`, { post_id: postId }, { withCredentials: true });
      } else {
        await axios.post(`${rootURL}/${username}/likePost`, { post_id: postId }, { withCredentials: true });
      }
      fetchLikes();
    } catch (err) {
      console.error('Error liking/unliking post:', err);
    }
  };

  const handleAddComment = async () => {
    if (newComment.trim() === '') return;

    try {

      await axios.post(`${rootURL}/${username}/createComment`, {
        post_id: postId,
        content: newComment
      }, { withCredentials: true });

      setNewComment('');
      fetchComments();
    } catch (err) {
      console.error('Error posting comment:', err);
    }
  };

  useEffect(() => {
    // Bluesky and federated posts have no local ID, so no likes or comments
    if (postId == null) return;
    fetchComments();
    fetchLikes();
  }, []);

  return (
    <div className='rounded-md bg-slate-50 w-full max-w-[1000px] space-y-2 p-3'>
      <div className='text-slate-800'>
        <span className='font-semibold'>@{user}</span> posted at {new Date(timePosted).toLocaleString()}
      </div>
      <div className='text-2xl font-bold'>
        {title}
      </div>
      <div>
        {description}
      </div>
      {image && (
        <div className="mt-2">
          <img src={uploadsURL + 'post_images/' + image} alt="Post image" className="max-w-full rounded-md" />
        </div>
      )}

      {postId != null && (
        <>
          {/* Like Button */}
          <div className="flex items-center space-x-2 mt-2">
            <button
              onClick={handleLike}
              className={`px-3 py-1 rounded-md ${liked ? 'bg-red-500 text-white' : 'bg-gray-200'}`}
            >
              {liked ? 'Unlike' : 'Like'}
            </button>
            <span className="text-sm text-gray-600">{likes} {likes === 1 ? 'like' : 'likes'}</span>
          </div>

          {/* Comments */}
          <div className="mt-4 space-y-2">
            <CommentThread
              comments={comments}
              refreshComments={fetchComments}
              postId={postId}
              username={username}
            />
          </div>

          {/* Add New Top-Level Comment */}
          <div className="flex space-x-2 mt-2">
            <input
              type="text"
              className="border border-gray-300 p-1 rounded-md flex-1"
              placeholder="Add a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
            />
            <button
              onClick={handleAddComment}
              className="bg-blue-500 text-white rounded-md px-3 py-1"
            >
              Post
            </button>
          </div>
        </>
      )}
    </div>
  );
}
