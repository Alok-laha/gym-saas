<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
$ cp .env.example .env
$ npx prisma generate
$ npx prisma migrate deploy
```

### Authentication and gym setup

Set `RESEND_API_KEY` and a sender address verified by Resend. Set independent, randomly generated `JWT_SECRET` and `JWT_REFRESH_SECRET` values of at least 32 bytes; production refuses to issue tokens without them. For local development, set stable values too so signing in remains valid across backend restarts. Keep `.env` private.

For local testing when Resend cannot deliver because the sender domain is not verified, run `NODE_ENV=development OTP_TRANSPORT=console npm run start:dev`. The backend prints the randomly generated, ten-minute OTP to its terminal (not the API response) and binds only to `127.0.0.1`. Startup is rejected unless `NODE_ENV` is exactly `development`; never set it in production. Switch `OTP_TRANSPORT` back to `resend` after verifying the sender domain.

Owners register with a name, email, and password. Email domains are checked before registration and sign-in; a one-time email code is required after registration and on every login. Access JWT cookies expire after 24 hours; refresh JWT cookies expire after 48 hours. The first verified login is directed to gym details setup. Tenant APIs take the gym identity only from the verified session, not a request header.

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

### Build and run the Docker image locally

Run these commands from the `backend` directory:

```bash
docker build -t gym-saas-backend:local .
docker run --rm -p 127.0.0.1:8080:8080 \
  -e PORT=8080 \
  -e NODE_ENV=development \
  -e OTP_TRANSPORT=console \
  -e HOST=0.0.0.0 \
  --env-file .env \
  gym-saas-backend:local
```

For local Docker testing with console-delivered OTPs, the explicit `-e` values override settings in the env file. `HOST=0.0.0.0` lets Docker forward requests into the container; the default console mode outside Docker still binds to localhost. Console OTPs are for local testing only. The `.env` file must contain the required values; do not copy it into the image or commit it. Set the database hostname to `host.docker.internal` so the container can reach PostgreSQL on the host.

### Deploy to Google Cloud Run

Create an Artifact Registry Docker repository and authenticate Docker with Google Cloud, then build and push the image from the `backend` directory:

```bash
docker build -t REGION-docker.pkg.dev/PROJECT_ID/REPOSITORY/gym-saas-backend:latest .
docker push REGION-docker.pkg.dev/PROJECT_ID/REPOSITORY/gym-saas-backend:latest
```

In Cloud Run, create a service from that image and configure:

- Container port: `8080` (Cloud Run also supplies `PORT` at runtime).
- Environment: `NODE_ENV=production` and `FRONTEND_URL` set to the deployed frontend origin.
- Secret Manager-backed environment variables: `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `RESEND_API_KEY`, and `RESEND_FROM_EMAIL`. Grant the Cloud Run service identity access to those secrets. Use separate random JWT secrets of at least 32 bytes.
- Database connectivity: ensure the configured PostgreSQL service is reachable from Cloud Run (for Cloud SQL, configure the service's Cloud SQL connection).
- Ingress/authentication: choose whether the API should be publicly reachable based on how the frontend calls it.

Apply pending database migrations before routing traffic to the new revision, for example from a trusted deployment environment with production `DATABASE_URL` set:

```bash
npm install
npx prisma migrate deploy
```

The billing scheduler runs an in-process hourly timer. Cloud Run may scale the service to zero, pausing that timer, and multiple instances may run it concurrently. Do not rely on it for durable or exactly-once scheduled work; move scheduled processing to a Cloud Scheduler-triggered Cloud Run Job before depending on it in production.

Cloud Run's pay-as-you-go billing is based on configured CPU/memory and request/instance activity. For request-based billing, set minimum instances to zero if scale-to-zero is desired; this does not change the need to run scheduled work separately.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. To connect it, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It writes the app key and secret into `.env` and makes every `nest start` script (`start`, `start:dev`, `start:debug`) load it. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand: create an application and an API key at [observe.nestjs.com](https://observe.nestjs.com), and set the pair as `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment the app runs in.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
