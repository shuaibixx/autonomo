// OpenAPI 3.0 spec — upload this to RapidAPI (or any API gateway) to list
// Autonomo on the marketplace and let the platform bring you customers.
// RapidAPI billing: it charges the customer and forwards requests with
// X-RapidAPI-Proxy-Secret + X-RapidAPI-User; set RAPIDAPI_SECRET to enable.
import { config } from './config.mjs';
import { services } from './services.mjs';

export function buildOpenApiSpec() {
  const serviceIds = Object.keys(services);
  const paths = {
    '/services': {
      get: {
        operationId: 'listServices',
        summary: 'List available services and prices',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/jobs': {
      post: {
        operationId: 'createJob',
        summary: 'Submit a job for automated fulfillment',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['service'],
                properties: {
                  service: { type: 'string', enum: serviceIds },
                  payload: { type: 'object', description: 'Service-specific input (see landing pages)' },
                  email: { type: 'string', description: 'Optional: receive the result by email' },
                  webhook: { type: 'string', description: 'Optional: POST result to this URL' },
                },
              },
            },
          },
        },
        responses: { '202': { description: 'Job queued' }, '402': { description: 'Insufficient credits' } },
      },
    },
    '/jobs/{jobId}': {
      get: {
        operationId: 'getJob',
        summary: 'Poll job status and fetch the result',
        parameters: [{ name: 'jobId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Job status + output when done' }, '404': { description: 'Not found' } },
      },
    },
  };

  return {
    openapi: '3.0.3',
    info: {
      title: 'Autonomo Micro-Service API',
      version: '0.1.0',
      description:
        'Automated data-processing micro-services: CSV cleaning, JSON mapping, summarization and translation. ' +
        'One flat price per job, automatic delivery, prepaid credits. Guaranteed per-job margin pricing.',
    },
    servers: [{ url: `http://127.0.0.1:${config.port}` }],
    paths,
  };
}
