import { createFileRoute } from "@tanstack/react-router";

// Signed, short-lived browser uploads into the private Vercel Blob store.
// This is a public form: the token is restricted to a single safe file path,
// approved content types and 8 MiB maximum per attachment.
export const Route = createFileRoute("/api/waiver-upload")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!process.env["BLOB_READ_WRITE_TOKEN"]) {
          return Response.json({ error: "خدمة المرفقات غير مهيأة" }, { status: 503 });
        }
        try {
          const { handleUpload } = await import("@vercel/blob/client");
          const body = await request.json();
          const result = await handleUpload({
            body,
            request,
            onBeforeGenerateToken: async (pathname) => {
              // Never permit arbitrary paths or arbitrary file types.
              if (!/^waiver-inbox\/[0-9a-f-]{36}\/[a-zA-Z0-9_.-]{1,90}\.(pdf|png|jpe?g|webp)$/i.test(pathname)) {
                throw new Error("اسم المرفق غير صالح");
              }
              const origin = request.headers.get("origin");
              const host = request.headers.get("host");
              if (origin && host && new URL(origin).host !== host) {
                throw new Error("مصدر الطلب غير مسموح");
              }
              return {
                allowedContentTypes: ["application/pdf", "image/png", "image/jpeg", "image/webp"],
                maximumSizeInBytes: 8 * 1024 * 1024,
                addRandomSuffix: true,
              };
            },
            onUploadCompleted: async () => {
              // The confirmed form submission records ownership and metadata.
            },
          });
          return Response.json(result);
        } catch (error) {
          console.error("[waiver-upload]", error instanceof Error ? error.message : "upload error");
          return Response.json({ error: "تعذر رفع المرفق. تحقق من الاتصال وحجم الملف ثم حاول مجددًا." }, { status: 400 });
        }
      },
    },
  },
});
