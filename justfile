set shell := ["zsh", "-cu"]

# every command runs with the tool versions pinned in mise.lock
yarn := "mise exec -- yarn"

# list available recipes (`just` with no arguments)
[private]
default:
    @just --list --unsorted

# install tools (mise) and dependencies (yarn)
install:
    mise install
    {{ yarn }} install

# run the site locally with live reload and open it in the browser
dev:
    {{ yarn }} astro dev --open

# same as dev, but reachable from your phone on the same Wi-Fi (use the "Network" URL)
phone:
    {{ yarn }} astro dev --host --open

# build the production site and serve it locally, exactly as Vercel will
preview: build
    {{ yarn }} astro preview --open

# stop a dev server left running in the background
stop:
    {{ yarn }} astro dev stop

# type-check the project
check:
    {{ yarn }} check

# format everything with prettier
format:
    {{ yarn }} format

# build the production site into dist/
build:
    {{ yarn }} build

# regenerate src/assets/portrait/* (stripped, sRGB, uncropped) from a raw photo
portrait source="photo.jpg":
    {{ yarn }} portrait {{ source }}

# (re)import posts from the Medium RSS feed into src/content/blog (never overwrites edited posts)
import-medium:
    {{ yarn }} import:medium
