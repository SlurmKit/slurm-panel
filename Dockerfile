FROM golang:1.26.12-alpine AS build
WORKDIR /src
COPY go.mod go.sum version.go VERSION ./
COPY apps/server/ apps/server/
COPY internal/ internal/
COPY packages/ui/ packages/ui/
RUN CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /out/slurm-panel ./apps/server

FROM alpine:3.22
RUN apk add --no-cache ca-certificates
COPY --from=build /out/slurm-panel /usr/local/bin/slurm-panel
COPY LICENSE NOTICE /usr/share/doc/slurm-panel/
USER 65532:65532
EXPOSE 8765
ENTRYPOINT ["slurm-panel", "--bind", "0.0.0.0"]
