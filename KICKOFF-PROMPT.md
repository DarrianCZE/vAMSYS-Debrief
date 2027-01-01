Paste everything below the line into Claude Code, opened in the repository folder. Delete this file once phase 1 is approved.

---

Read AGENTS.md, then every file in docs/, including docs/vendor/, the pictures in docs/design/ and the HTML files in docs/design/source/. The design is approved by me, and these documents replace any earlier prompt or chat.

Do phase 1 from docs/DESIGN.md, section 11:

1. Check our documents against the OpenAPI files in docs/vendor/. List anything wrong, missing or contradictory. If the files aren't there, stop and tell me.
2. Point out risks that could change the design, especially long requests on shared hosting, the rate limit, and anything that could weaken docs/GDPR.md or docs/SECURITY.md. Try to find security holes in the design. Don't reopen approved decisions without a concrete reason.
3. Propose the file structure, the interface for slide modules, the exact config.php format, and how you'll run the tests.
4. Describe in a few sentences how you'll design the slides that have no picture yet, in the Livery style.
5. List the questions only I can answer, most important first.

Write no application code yet. Wait for my approval before phase 2.
