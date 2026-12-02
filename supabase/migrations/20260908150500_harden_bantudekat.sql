create policy deny_direct_access on public.users for all using (false) with check (false);
create policy deny_direct_access on public.sessions for all using (false) with check (false);
create policy deny_direct_access on public.challenges for all using (false) with check (false);
create policy deny_direct_access on public.rates for all using (false) with check (false);
create policy deny_direct_access on public.jobs for all using (false) with check (false);
create policy deny_direct_access on public.offers for all using (false) with check (false);
create policy deny_direct_access on public.messages for all using (false) with check (false);
create policy deny_direct_access on public.events for all using (false) with check (false);
create policy deny_direct_access on public.reviews for all using (false) with check (false);
create policy deny_direct_access on public.reports for all using (false) with check (false);
create policy deny_direct_access on public.admin_log for all using (false) with check (false);

create index admin_log_actor on public.admin_log(actor);
create index events_actor on public.events(actor);
create index messages_sender on public.messages(sender);
create index reports_author on public.reports(author);
create index reports_job on public.reports(job_id);
create index reviews_author on public.reviews(author);

