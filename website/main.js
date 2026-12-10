if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.querySelectorAll("video[autoplay]").forEach((video) => {
    video.removeAttribute("autoplay");
    video.pause();
  });
}

const hero = document.getElementById("hero-video");
if (hero && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  hero.muted = true;
  hero.play().catch(() => {});
}

const playButtons = document.querySelectorAll("[data-play]");

playButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    const video = document.getElementById(button.dataset.play);
    if (!video) return;
    video.loop = false;
    video.muted = false;
    video.controls = true;
    if (video.currentTime > 0.05) {
      await new Promise((resolve) => {
        const done = () => {
          video.removeEventListener("seeked", done);
          resolve();
        };
        video.addEventListener("seeked", done);
        video.currentTime = 0;
      });
    }
    try {
      await video.play();
      button.hidden = true;
    } catch {
      video.muted = true;
      video.loop = true;
      await video.play().catch(() => {});
    }
  });
});

const field = document.querySelector(".field");

document.querySelectorAll(".sticker").forEach((el) => {
  let drag = null;

  el.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const rect = el.getBoundingClientRect();
    drag = {
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
    el.classList.add("dragged");
    el.setPointerCapture(event.pointerId);
  });

  el.addEventListener("pointermove", (event) => {
    if (!drag || !field) return;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4) drag.moved = true;
    if (!drag.moved) return;
    const parent = field.getBoundingClientRect();
    el.style.left = `${event.clientX - drag.dx - parent.left}px`;
    el.style.top = `${event.clientY - drag.dy - parent.top}px`;
    el.style.right = "auto";
  });

  el.addEventListener("pointerup", () => {
    drag = null;
  });
});

const revealReduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
document.querySelectorAll(".reveal").forEach((el) => {
  if (revealReduce) {
    el.classList.add("in");
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        el.classList.add("in");
        observer.disconnect();
      });
    },
    { threshold: 0.18, rootMargin: "0px 0px -8% 0px" },
  );
  observer.observe(el);
});

document.querySelectorAll(".accordion .item button").forEach((button) => {
  button.addEventListener("click", () => {
    const item = button.parentElement;
    const open = item.classList.contains("open");
    item.parentElement.querySelectorAll(".item").forEach((other) => {
      other.classList.remove("open");
      other.querySelector("button").setAttribute("aria-expanded", "false");
    });
    if (!open) {
      item.classList.add("open");
      button.setAttribute("aria-expanded", "true");
    }
  });
});
