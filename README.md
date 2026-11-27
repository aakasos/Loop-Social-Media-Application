# Loop – Social Media Application

A social media web application where users create profiles, share posts with photos or videos, like and comment on posts, tag content, follow other users, receive notifications and explore trending content.

It is built with Node.js and plain JavaScript, with **no dependencies**, so there is no `npm install` step.

## Features

| Requirement | Implementation |
|---|---|
| User profiles | Register and log in, display name, bio, post / follower / following counts, profile page |
| Share posts | Text posts of up to 500 characters; authors can delete their own posts |
| Like and comment | Like and unlike with one click; comment threads on every post |
| Image / video uploads | PNG, JPEG, GIF, WebP, MP4 and WebM, with a type and size check |
| Post tagging | `#hashtags` become clickable tags that filter the feed; `@mentions` link to profiles |
| Follow users (optional) | Follow and unfollow, a "Following" feed, and "Who to follow" suggestions |
| Notifications (optional) | Likes, comments, follows and mentions, with an unread badge that updates automatically |
| Trending content (optional) | Trending tags and most engaging posts from the last 7 days |

## Project structure

```
social-media-app/
├── server.js            ← program: HTTP server, REST API and business logic
├── public/
│   └── index.html       ← program: web interface (HTML, CSS, JavaScript)
├── test/
│   └── demo.js          ← automated demo that tests every feature
├── output/
│   ├── sample_output.txt    ← transcript of the demo run
│   └── *.png                ← screenshots of the running app
├── package.json
└── README.md
```

## Requirements

- Node.js 18 or newer
- A modern browser

## How to run

```bash
git clone <your-repo-url>
cd social-media-app
npm start
```

Open **http://localhost:3000** in your browser.

To try the social features, create two or three accounts (use a private window for each extra account), then post, follow, like and comment between them.

Options: `PORT=4000 npm start` changes the port, and `DATA_DIR=/path npm start` changes where data and uploads are stored (default: `./data`).

## How to use

1. Enter a username (3–16 letters, numbers or `_`) and a password, then click **Create account**.
2. Open **My profile** to set a display name and bio.
3. On **Home**, write a post. Add `#tags` and `@mentions`, and click **Photo or video** to attach media.
4. Click ♡ to like, **Comments** to read or write comments, and a `#tag` to see all posts with that tag.
5. Use **Who to follow** or a profile page to follow people, then open **Following** for their posts.
6. Open **Notifications** to see likes, comments, follows and mentions, and **Trending** to see what is popular.

## Run the automated demo

```bash
npm test
```

The demo starts the server and checks accounts, uploads, tags, follow, likes, comments, notifications, trending content and permissions. It saves the results to `output/sample_output.txt`.

## Output

Sample run from `output/sample_output.txt` (shortened):

```
--- 2. Posts, image/video upload and tags ---
alice posted an image: tags = [photography,sunset], media = image (/uploads/7ada575b57f0fa4b.png)
[PASS] uploaded image is served back correctly
Disallowed file type -> Only PNG, JPEG, GIF, WebP, MP4 or WebM files are allowed.

--- 3. Follow, like and comment ---
bob followed alice (alice now has 1 follower)
bob liked alice's post -> 1 like
bob commented: "Beautiful colours!" -> 1 comment

--- 5. Trending content and tag search ---
   1. #photography  (2 posts, score 5)
   2. #sunset  (1 post, score 4)
   3. #coffee  (1 post, score 1)

Result: all checks passed
```

Screenshots in `output/`: login, home feed with a photo post, comments, trending, notifications and profile.

## API overview

| Method and path | Purpose |
|---|---|
| `POST /api/register`, `POST /api/login` | Create an account or sign in (returns a token) |
| `GET /api/me`, `PUT /api/profile` | Read or edit your profile |
| `GET /api/users`, `GET /api/users/:name` | People list and profile pages |
| `POST /api/follow/:name` | Follow or unfollow |
| `GET /api/feed?scope=following&tag=x` | Feed, optionally filtered |
| `POST /api/posts`, `DELETE /api/posts/:id` | Create or delete a post (with optional media) |
| `POST /api/posts/:id/like`, `POST /api/posts/:id/comments` | Like or comment |
| `GET /api/trending` | Trending tags and posts |
| `GET /api/notifications`, `POST /api/notifications/read` | Notifications |

All routes except register and login need the header `Authorization: Bearer <token>`.

## Trending score

Each post from the last 7 days adds `1 + likes + comments` to every tag it contains. Tags are ranked by total score.

## Security notes

- Passwords are salted and hashed with scrypt.
- All user text is escaped before display.
- Uploads are limited to a fixed list of image and video types, are saved under random file names, and are limited to 8 MB.

## Limitations and next steps

- Data is stored in a JSON file, which suits a project or demo; use a database such as PostgreSQL or MongoDB for many users.
- Uploaded media stays on the server's disk; use object storage (for example S3) in production.
- The client checks for new notifications every 4 seconds; WebSockets would make this instant.
- Ideas: direct messages, post editing, search, hashtag pages, profile pictures, and video thumbnails.

## License

MIT
