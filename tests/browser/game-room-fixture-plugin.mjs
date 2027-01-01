// Run the room components in the browser fixture without a Next.js server.
const modules = {
  "@sentry/nextjs":
    "export function getClient(){return undefined} export function init(){} export function withScope(){} export function captureException(){}",
  "next/link":
    "export default function Link({href,children,...p}){ return <a href={href} {...p}>{children}</a> }",
  "next/image":
    "export default function Image({fill,unoptimized,priority,...p}){ return <img {...p} style={fill ? {position:'absolute', inset:0, width:'100%', height:'100%'} : undefined}/> }",
  "next/navigation":
    "export function usePathname(){return location.pathname} export function useRouter(){return {push:href=>location.assign(href),refresh(){}}}",
  "next/dynamic":
    "import {lazy, Suspense} from 'react'; export default function dynamic(load){const Stage=lazy(async()=>({default:await load()})); return props=><Suspense fallback={null}><Stage {...props}/></Suspense>}",
};

export const gameRoomBrowserPlugin = {
  name: "next-fixture-boundary",
  setup(builder) {
    builder.onResolve({ filter: /^\/images\// }, ({ path }) => ({ path, external: true }));
    builder.onResolve({ filter: /^(next\/|@sentry\/nextjs$)/ }, ({ path }) =>
      modules[path] ? { path, namespace: "fixture" } : undefined,
    );
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
      loader: "tsx",
      contents: modules[path],
      resolveDir: process.cwd(),
    }));
  },
};
