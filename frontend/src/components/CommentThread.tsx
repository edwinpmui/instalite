import { useState } from 'react';
import axios from 'axios';
import { rootURL } from '../config';

interface CommentData {
  comment_id: number;
  content: string;
  timestamp: string;
  parent_comment_id: number | null;
  username: string;
}

export default function CommentThread({
  comments,
  parentId = null,
  refreshComments,
  postId,
  username,
}: {
  comments: CommentData[];
  parentId?: number | null;
  refreshComments: () => void;
  postId: number;
  username: string;
}) {
  const [replyContent, setReplyContent] = useState('');
  const [replyingTo, setReplyingTo] = useState<number | null>(null);

  const handleReply = async (parentCommentId: number) => {
    if (replyContent.trim() === '') return;

    try {
      await axios.post(`${rootURL}/${username}/createComment`, {
        post_id: postId,
        parent_comment_id: parentCommentId,
        content: replyContent,
      }, { withCredentials: true });

      setReplyContent('');
      setReplyingTo(null);
      refreshComments();
    } catch (err) {
      console.error('Error replying to comment:', err);
    }
  };

  return (
    <div className="ml-4 space-y-2">
      {comments
        .filter(comment => comment.parent_comment_id === parentId)
        .map(comment => (
          <div key={comment.comment_id} className="bg-gray-100 p-2 rounded-md">
            <span className="font-semibold">@{comment.username}</span>
            <span className="text-gray-600 ml-2 text-sm">{new Date(comment.timestamp).toLocaleString()}</span>
            <div className="ml-2">{comment.content}</div>

            <button
              className="text-blue-500 text-sm mt-1"
              onClick={() => setReplyingTo(comment.comment_id)}
            >
              Reply
            </button>

            {replyingTo === comment.comment_id && (
              <div className="flex space-x-2 mt-1">
                <input
                  type="text"
                  className="border border-gray-300 p-1 rounded-md flex-1"
                  placeholder="Write a reply..."
                  value={replyContent}
                  onChange={(e) => setReplyContent(e.target.value)}
                />
                <button
                  onClick={() => handleReply(comment.comment_id)}
                  className="bg-blue-500 text-white rounded-md px-2"
                >
                  Send
                </button>
              </div>
            )}

            {/* Recursively render replies */}
            <CommentThread
              comments={comments}
              parentId={comment.comment_id}
              refreshComments={refreshComments}
              postId={postId}
              username={username}
            />
          </div>
        ))}
    </div>
  );
}
