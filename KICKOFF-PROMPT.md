Paste this into Claude Code, opened in the repository folder. Then delete this file.

---

Read AGENTS.md, then every file in docs/, including docs/vendor/ if it exists. These documents replace any earlier prompt for this project.

Do phase 1 from docs/DESIGN.md, section 11:

1. Check our documents against the OpenAPI files in docs/vendor/. List anything wrong, missing or contradictory. If the files aren't there, tell me.
2. Challenge the design. Point out risks, especially long requests on shared hosting, the rate limit, and matching PIREPs to bookings for aircraft types.
3. Propose the file structure, the interface for slide modules, and the final configuration format.
4. Describe your visual direction for the slides in a few sentences, with colours and fonts for the default theme.
5. List the questions only I can answer.

Write no application code yet. Wait for my approval before phase 2.
