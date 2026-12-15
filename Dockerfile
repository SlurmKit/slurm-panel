FROM python:3.13-slim
WORKDIR /app
COPY server.py app.js form.js index.html style.css ./
USER 65532:65532
EXPOSE 8765
ENTRYPOINT ["python", "-B", "server.py", "--bind", "0.0.0.0"]
