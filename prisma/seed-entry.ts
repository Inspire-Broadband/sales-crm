/**
 * The actual `tsx`-invoked entry point for `prisma db seed`
 * (`prisma.config.ts`'s `seed: "tsx prisma/seed-entry.ts"`). Kept separate
 * from `prisma/seed.ts` itself so that file can stay a plain, importable
 * module — `seed.integration.test.ts` imports `seedRolesAndPermissions`/
 * `seedAdminUser` from it directly — with no fragile "is this the main
 * module?" runtime detection needed to stop `main()` from firing on
 * import.
 *
 * (A previous version of `seed.ts` used
 * `import.meta.url === pathToFileURL(process.argv[1]).href` for that
 * detection. It silently broke whenever `process.argv[1]` was reached
 * through a symlinked path, since `pathToFileURL` doesn't resolve
 * symlinks but `import.meta.url` reflects the fully-resolved path Node
 * actually loaded — `main()` would never run, and the process would exit
 * 0 with no error. This file sidesteps that class of bug entirely: it has
 * exactly one job, invoke `main()`, and nothing about that job depends on
 * comparing paths.)
 */
import { main, prisma } from "./seed";

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
