# embedjs-postgres

<p>
<a href="https://www.npmjs.com/package/@llm-tools/embedjs"  target="_blank"><img alt="NPM Version" src="https://img.shields.io/npm/v/%40llm-tools/embedjs?style=for-the-badge"></a>
<a href="https://www.npmjs.com/package/@llm-tools/embedjs"  target="_blank"><img alt="License" src="https://img.shields.io/npm/l/%40llm-tools%2Fembedjs?style=for-the-badge"></a>
</p>

This package extends and offers additional functionality to [embedJs](https://www.npmjs.com/package/@llm-tools/embedjs). Refer to the documentation there for more details.

It adds Postgres (with the pgvector extension) as a vector database for embedJs, including the managed Postgres that comes with a [Floo](https://getfloo.com) app. Pass that database's connection string to `PostgresDb`, or set it as `DATABASE_URL`.
