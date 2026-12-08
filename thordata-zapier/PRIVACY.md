# Privacy

This production integration sends connection credentials only to its fixed Thordata service origins. Public schemas are requested without credentials. Thordata and Zapier process your search queries, task inputs, and collected results to execute your workflow.

Credentials belong in Zapier connection fields, never in action parameters or shared workflow samples. Application outputs remove known credential values and authentication fields. Legacy credential-bearing file URLs remain internal and are resolved again during file hydration.

Collected data may contain personal information and multilingual text. Configure workflow destinations and retention appropriately. This package does not maintain an independent database. Zapier and Thordata control their own service retention and logging.

Local developer smoke reports contain sanitized case status and timing only. Real datasets, secret-bearing URLs, and credentials must not be committed. Hosted HTTP-log scrubbing must be verified separately before treating a deployment as production-ready.

For product support, see [Thordata documentation](https://doc.thordata.com).
