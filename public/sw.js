self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate")
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            "PocketBank potřebuje připojení k internetu. Připojte se a obnovte stránku.",
            { headers: { "Content-Type": "text/plain;charset=utf-8" } },
          ),
      ),
    );
});
