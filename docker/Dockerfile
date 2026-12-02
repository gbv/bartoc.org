FROM node:22-alpine
WORKDIR /usr/src/app

## Show version numbers for Node and npm
RUN node -v
RUN npm -v

## We need bash, coreutils, git, jq
RUN apk add bash coreutils
RUN apk add git
RUN apk add jq
# Perl needed for some scripts
RUN apk add perl

## Copy source and install dependencies
RUN mkdir ./bartoc
COPY . ./bartoc
RUN cd bartoc && npm ci
RUN cd bartoc && npm run build

COPY docker/ecosystem.config.json .

## Make Docker-related scripts available in root folder
COPY docker/*.sh .

## Get latest JSKOS Server and install dependencies
RUN git clone https://github.com/gbv/jskos-server.git && cd jskos-server && npm ci

## Include the auxiliary vocabulary sources for the manual setup script
RUN git clone https://github.com/gbv/bartoc-vocabularies.git

## Folder for configuration files (to be mapped as volume)
RUN mkdir /config

# Use pm2 to run app
RUN npm i -g pm2 wait-on

CMD ["bash", "entrypoint.sh"]
