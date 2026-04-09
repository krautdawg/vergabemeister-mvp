export function GET() {
  return Response.json({
    ok: true,
    app: "vergabemeister-app",
    stack: "nextjs-typescript",
  });
}
