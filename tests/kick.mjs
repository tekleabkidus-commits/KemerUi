// Does the ball of a football design really fly? It is watched as it plays by itself.

/** How far the ball travels across each football picture that shows, as a part of its width. */
export const travels = (locator) =>
    locator.evaluateAll(async (hosts) => {
        const pictures = hosts.flatMap((host) =>
            [...(host.shadowRoot || host).querySelectorAll(".act")].filter(
                (one) => one.getBoundingClientRect().width > 0,
            ),
        );
        const places = pictures.map(() => []);
        // One round takes 9 seconds.
        for (const end = performance.now() + 9300; performance.now() < end;) {
            pictures.forEach((one, i) => {
                const ball = one.querySelector(".bs")?.getBoundingClientRect();
                if (ball) places[i].push(ball.left + ball.width / 2);
            });
            await new Promise((done) => setTimeout(done, 60));
        }
        return pictures.map((one, i) =>
            places[i].length
                ? (Math.max(...places[i]) - Math.min(...places[i])) /
                  one.getBoundingClientRect().width
                : 0,
        );
    });
