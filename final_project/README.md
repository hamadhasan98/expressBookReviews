# BooksOnline

A RESTful book review service built with Node.js and Express, based on the
[IBM expressBookReviews skeleton](https://github.com/ibm-developer-skills-network/expressBookReviews).

## Run

```sh
npm install
npm start        # http://localhost:5000
npm run dev      # restarts on file changes
npm test
```

Optional environment variables: `PORT`, `JWT_SECRET`, `SESSION_SECRET`.
Secrets are generated on each start if unset. Users, sessions and reviews are
kept in memory and are lost on restart.

## Web page

Open http://localhost:5000/app to browse, search and review books. The page is
plain HTML, CSS and JavaScript in `public/` and uses the endpoints below.

## Endpoints

| Method | Path | Purpose | Login |
| --- | --- | --- | --- |
| GET | `/` | List all books | |
| GET | `/isbn/:isbn` | Get a book by ISBN (sample data uses 1-10) | |
| GET | `/author/:author` | Search by author | |
| GET | `/title/:title` | Search by title | |
| GET | `/review/:isbn` | Get a book's reviews | |
| GET | `/async/books`, `/async/isbn/:isbn`, `/async/author/:author`, `/async/title/:title` | The same lookups, made through Axios | |
| POST | `/register` | Register with `username` and `password` | |
| POST | `/customer/login` | Log in and receive a session cookie | |
| POST | `/customer/logout` | End the session | |
| PUT | `/customer/auth/review/:isbn` | Add or modify your review | Yes |
| DELETE | `/customer/auth/review/:isbn` | Delete your review | Yes |

Author and title searches ignore case and match partial text. Review text goes
in the JSON body as `review`, or in the query string as `?review=...`.

## Try it with cURL

Run these in Git Bash, macOS or Linux. In Postman, cookies are kept automatically.

```sh
curl localhost:5000/author/austen

curl -X POST localhost:5000/register -H "Content-Type: application/json" \
  -d '{"username":"alice","password":"password123"}'

curl -c cookies.txt -X POST localhost:5000/customer/login -H "Content-Type: application/json" \
  -d '{"username":"alice","password":"password123"}'

curl -b cookies.txt -X PUT localhost:5000/customer/auth/review/1 -H "Content-Type: application/json" \
  -d '{"review":"A classic"}'

curl localhost:5000/review/1

curl -b cookies.txt -X DELETE localhost:5000/customer/auth/review/1
```
