FROM python:3.13-slim
WORKDIR /app
COPY server.py LICENSE NOTICE ./
COPY apps/server/panel.py apps/server/
COPY packages/ui/ packages/ui/
USER 65532:65532
EXPOSE 8765
ENTRYPOINT ["python", "-B", "server.py", "--bind", "0.0.0.0"]
