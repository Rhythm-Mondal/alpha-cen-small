# Submission

- Name: Rhythm Mondal
- Submission date (YYYY-MM-DD): 2026-12-12
- Hours actually spent: 4.5
- Repository / how to run it: https://github.com/Rhythm-Mondal/alpha-cen-small

## 1. Understanding the request

My understanding of the problem was to integrate a ML/AI utility pipeline/tool to an already existing system. The tool should slot into a already existing workflow or be usable by a worker. And this is problem I targetted to solve, make an utility that when supplied with a file can extract data and also forward said data to the accounting server or generate payload suitable for upload to accounting service.

## 2. What you would have asked the client

| What you wanted to ask | The assumption you made | Why |
|---|---|---|
| Is this supposed to be used by humans or be part of an ingestion pipeline  | used by an human data entry | ease of showcasing |
| For invoices that are image only, are all pages of the invoice in one image or spread over multiple | single contains full invoice | for simplicity

## 3. Scoping decisions

> This assignment does not fit in 8 hours. What did you include, what did you cut,
> and why in that order?

**What you built**

- A tool that can extract data from invoice line by line
- Numerical values are extracted properly, functional worlds (units, quanties) are extracted properly
- Simple extracted content validation (values add up, tax applied properly)
- A front-end for ease of use and better showcasing result 

**What you left out, and why**

- A proper extracted data validation. For files with text-layer it would be possible with a naive process but for images/scans another OCR would need to be used and it's own accuracy for japanese languge would need to be attested for
- Batch file processing for extraction. Services expose endpoints/mechanism for high volume content processing. Requires webhook implementation and thus was avoided for this example that runs on local.
- File pre processing, things like adjusting for skew, bad lighting, bad contrast for images, removing blank pages for both pdf and images to save token. Left out for pipeline simplicity. 


## 4. Design and technology choices

The OCR/IDP service that was used was mindee (https://app.mindee.com), with free trial subscription. 
This service was selected because 1. it is a dedicated document service, 2. it has a free trial with no upfront cost and an free (but limited) document parser preview to test it's capability beforehand, it supports japanese for Invoice parsing and has generouse free credits. 

Other notable services that were considered but not used,

- AWS textract: Invoice API does not support japanese
- Azure document intelligence: Invoice API does not support hand written japanese
- Google document AI: most complete service (more reliable). Requires upfront 30 usd investment before usage, I am unwilling to spend money for a demo task

Other techniques were researched but not used,

- General LLM's: All require subscription cost for API usage, API does not have built in document parsing/adjustment, would require other services for that. For volume would cost more.
- OCR+Rules: Would require substantially more work and the industry standards are moving away from this.
- Layout aware Models: Still used more robust than OCR but less one stop solution

End to End Flow:
The service recieves a file as input, then Mindee's extract document api is called. If success it returns a json with extracted data. The data is stored. The raw response can be extracted with an API or an accounting api ready format can also be get via API. Then an API call can send specific job id to the accounting service with edited information if need be. Failures are indicated. And all actions are logged.

Diagram:

```mermaid

flowchart TD
A[File arrives] --> B[Job id assinged] --> C[Multi-part call to Mindee] --> D{extraction possible}
D -->|yes| E[Data stored for reviw] --> F{action}
D -->|no| G[ignored] --> Z[outcome logged]
F -->|Get data| H[Returns Payload for accounting service]
F -->|Edit| I[Modify data] --> F
F -->|Approve| J[Data posted to accounting service] --> Z
```

## 5. How you used AI, and how you checked it

**What you delegated to AI**
Part of the research into available tools, industry standard pipelines and bulk of the coding work was done by the AI. The overall flow, what technology to use, how the different parts of system would communicate and bugfixes where handled by me.

**How you verified the output**
I compartmentalise the task into small chunks, I give exact instructions to the AI on what needs to be implemented. I ask it to give a preview of what its implementation is going to be. This way I can see what is being written and adjust if it's not to my liking. I do trust the AI to do some boiler plate stuff like structring the client adapter, api logic ect. But I dictate what to build and in guid how to build it. 

**A case where the AI got it wrong** (one example is enough, if you have one)
AI does have the tendancy to over-engineer. In this work there isn't any but from experience AI codes in a way that is more complex than necessary. With the process I follow the output becomes slightly slower but I can reign in it's choices more quickly and adjustments need less time.


## 6. Integrating with the accounting system

The system interfaces with the API's. It checks the `/health` endpoint, if it responds negative then all actions are blocked. API's like `/tax-codes` and `/partners` are used to verify the contents of the extraction. if the extracted partner code/tax code does not exist it is simply ignored with a failure response and logged. 

No invoice failed to be registered. However, failures are handled in the following way, the submit api's response list the results for invoice files, for each file it's success status and failure message is sent. Also it is also stored in run log in `/logs` flolder.   

| Invoice | Result | How you handled it |
|---|---|---|
|  |  |  |

## 7. Cost, limits, and risk in production

- **Cost per invoice** (and what makes it up): 0.1 usd per page, assuming avg. 5 pages per invoice is 0.5 usd. Enterprise calculation may be different.
- **Monthly cost at 1,000 invoices per month**: 250 pages are free every month, assuming avg. 5 pages per invoice 475.0 usd per month. Enterprise calculation may be different. Non enterprise is 500 pages per month at maximum.
- **Processing time per invoice**: 5-7 seconds. Depending on file size and network speed.
- **Where this breaks first**: The first place it breaks if the OCR services API key becomes invalid, api version becomes depricated or if the service goes down. But as this is a standalone service it should not break the entire production runtime.  
- **How you would find out if something was registered incorrectly**: For each run a log file is stored. If something was registered incorrectly checking the logs would be a suitable place to start.

## 8. What you would do with another 8 hours

1. Make the system more service agnostic 
2. Design the system more as a module rather than a tool, makes it easily slottable into automated pipelines.
3. Add proper mechanism for extracted content validation. Currently it has very simple validation and basically trusts the extracted contents.
 