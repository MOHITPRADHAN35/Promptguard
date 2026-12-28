FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && mkdir /data && chown 10001 /data
COPY gateway.py metrics.py ./
COPY dist ./dist
USER 10001
CMD ["uvicorn","gateway:app","--host","0.0.0.0","--port","8080","--no-access-log"]
