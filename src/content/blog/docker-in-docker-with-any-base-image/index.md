---
title: "Creating a Docker in Docker (DinD) container with any base image"
description: "Add Docker-in-Docker to any base image, from the CLI or with a Dockerfile, for CI/CD runners, Kubernetes-in-Docker and more."
pubDate: 2024-07-31
tags: ["dockerfiles", "kubernetes", "docker", "docker-in-docker"]
mediumUrl: "https://ferdinandkeller.medium.com/creating-a-docker-in-docker-dind-container-with-any-base-image-7ce3a4d44021"
cover: "./cover.jpg"
coverAlt: ""
coverCaption: "Photo by [Paul Teysen](https://unsplash.com/@hooverpaul55?utm_source=medium&utm_medium=referral) on [Unsplash](https://unsplash.com?utm_source=medium&utm_medium=referral)"
---

The title is pretty self-explanatory. The goal is to add DinD capabilities to any image you might want to, in order to make CI/CD, Kubernetes in docker, and many more as easy as a breeze.

I will use the Ubuntu 24.04 image as a base, but you can adapt this to your personal needs.

## Using the CLI

```sh
docker run -it --privileged ubuntu:24.04 bash
```

The command above creates a new ubuntu container, with an interactive bash shell, in privileged mode.

Once inside the shell, update your packages, and install docker using the [official documentation](https://docs.docker.com/engine/install/). Go to “Supported Platforms”, select your OS (here Ubuntu), and run the instructions.

Now you have docker available, but if you type docker ps, you will get an exception telling you the socket isn’t available. That’s because we haven’t started the docker daemon yet. To do that, execute:

```sh
nohup dockerd >/dev/null 2>&1 &
```

The nohup (or no-hang-up) command will ignore the shell closing, and the ampersand will make sure you don’t lose control of your shell by starting it in the background. The rest makes sure the output of the daemon does not appear in your shell (as you will likely not need it).

Now the docker ps command works perfectly ! (always make sure to run the command as root, else it won’t work)

## Using a Dockerfile

Here is a sample :

```dockerfile
# start from a base image
FROM ubuntu:24.04

# install docker
RUN apt-get update && \
    apt-get install -y ca-certificates curl && \
    install -m 0755 -d /etc/apt/keyrings && \
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc && \
    chmod a+r /etc/apt/keyrings/docker.asc && \
    echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
    tee /etc/apt/sources.list.d/docker.list > /dev/null && \
    apt-get update && \
    apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# start the container
CMD ["dockerd"]
```

Once again, for the “install docker” section, use the [official documentation](https://docs.docker.com/engine/install/). But be aware that we removed the sudo, as we are already root and sudo isn’t installed. We also added -y to the install commands, to make sure it completes properly without your constant feedback.

The CMD instruction is set on the docker daemon, that way you can shell into your container, and immediately use the docker commands. But if you need to start multiple services/daemons, then you will have to complicate the setup slightly, maybe using something like supervisord.

Once those are created, you only have to run:

```sh
docker build -t dind .
CONTAINER_ID=$(docker run --privileged --rm -d dind)
docker exec -it $CONTAINER_ID /bin/bash
```
