/**
 * 谁能看哪篇文档，只在 documents 的策略里写一次；chunks 跟着 documents 走。
 * 应用用 app_reader 连接：它不是表的所有者，绕不过策略。
 */
export const schema = `
create extension if not exists vector;

create table documents (id text primary key, title text not null);
create table chunks (
  id text primary key,
  doc_id text not null references documents on delete cascade,
  body text not null,
  embedding vector(8) not null
);
create table group_members (user_id text, group_id text, primary key (user_id, group_id));
create table document_access (doc_id text references documents on delete cascade, group_id text, primary key (doc_id, group_id));

create index on chunks (doc_id);
create index on document_access (group_id);
create index chunks_embedding on chunks using hnsw (embedding vector_cosine_ops);

create role app_reader;
grant select on documents, chunks, group_members, document_access to app_reader;

alter table documents enable row level security;
alter table chunks enable row level security;

-- 没设置 app.user_id 时，匹配不到任何人，所以什么也看不到。
create policy read_documents on documents for select to app_reader using (
  id in (
    select a.doc_id from document_access a join group_members m using (group_id)
    where m.user_id = current_setting('app.user_id', true)
  )
);
-- 这里的子查询同样受 documents 的策略限制。
create policy read_chunks on chunks for select to app_reader using (doc_id in (select id from documents));
`
