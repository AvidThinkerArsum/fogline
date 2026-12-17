# Fogline

Studio site for Fogline, a Pacific Northwest landing-page studio.

Plain HTML, CSS and JavaScript, with no build step. Open `index.html`, or serve the folder:

```bash
python3 -m http.server 4173
```

- The hero fog is a WebGL shader in `main.js`.
- The contact form posts to FormSubmit (formsubmit.co), which forwards to the studio inbox. The first submission sends an activation email to that inbox, and nothing is delivered until it's confirmed.
- Prices, the Care fee and the guarantees are drafts and still need sign-off.
