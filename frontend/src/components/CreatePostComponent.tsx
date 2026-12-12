import { useState, useRef } from 'react';
import axios from 'axios';
import { useParams } from 'react-router-dom';
import { rootURL } from '../config';

function CreatePostComponent({ updatePosts }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const { username } = useParams();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (title.trim() === "" && content.trim() === "" && !image) {
      alert("Please enter a title, content, or upload an image.");
      return;
    }

    try {
      // 1. Create post first
      const response = await axios.post(`${rootURL}/${username}/createPost`, {
        title,
        content,
      }, { withCredentials: true });

      const { post_id } = response.data;

      // 2. Upload image (if selected)
      if (image) {
        const formData = new FormData();
        formData.append("file", image);

        await axios.put(`${rootURL}/uploadPostPhoto?post_id=${post_id}`, formData, {
          withCredentials: true,
          headers: { 'Content-Type': 'multipart/form-data' },
        });

      }

      // Clear form
      setTitle('');
      setContent('');
      setImage(null);
      if (fileInputRef.current) fileInputRef.current.value = '';

      updatePosts();
    } catch (error) {
      console.error("Error creating post:", error);
    }
  };

  return (
    <div className='w-screen h-screen flex justify-center'>
      <form onSubmit={handleSubmit}>
        <div className='rounded-md bg-slate-50 p-6 space-y-2 w-full max-w-xl'>
          <div className='font-bold flex justify-center text-2xl mb-4'>
            Create Post
          </div>

          <div className='flex flex-col space-y-2'>
            <label htmlFor="title" className='font-semibold'>Title</label>
            <input
              id="title"
              type="text"
              className='outline-none bg-white rounded-md border border-slate-100 p-2'
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <label htmlFor="content" className='font-semibold'>Content</label>
            <textarea
              id="content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="border border-gray-300 p-2 rounded-md"
              rows={4}
            ></textarea>

            <label htmlFor="imageUpload" className='font-semibold'>Upload Image</label>
            <input
              id="imageUpload"
              type="file"
              accept="image/*"
              ref={fileInputRef}
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  setImage(e.target.files[0]);
                }
              }}
              className='border border-gray-300 p-2 rounded-md'
            />

          </div>

          <div className='w-full flex justify-center mt-4'>
            <button
              type="submit"
              className='px-4 py-2 rounded-md bg-indigo-500 text-white font-bold'
            >
              Create Post
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default CreatePostComponent;
