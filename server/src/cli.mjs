import { main } from './index.mjs';

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
