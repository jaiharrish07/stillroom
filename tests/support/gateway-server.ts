import { startGateway } from "./gateway.ts";

const { url } = await startGateway(Number(process.env.GATEWAY_PORT ?? 54321));
console.log(`Test database at ${url}`);
