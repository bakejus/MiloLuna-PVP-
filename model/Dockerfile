FROM public.ecr.aws/docker/library/python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

COPY wait-for-server.sh /wait-for-server.sh
RUN chmod +x /wait-for-server.sh

CMD ["python", "llm.py"]
