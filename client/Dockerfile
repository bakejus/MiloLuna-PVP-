FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE ${CLIENT_PORT:-5173}

ENV CLIENT_PORT=5173

CMD sh -c "npm run dev -- --host 0.0.0.0 --port ${CLIENT_PORT}"
