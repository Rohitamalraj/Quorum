"use client";
import { api } from "@/lib/api";
import { usePoll } from "@/lib/hooks";
import { ckb } from "@/lib/format";
import Link from "next/link";
import { ConvictionBar } from "@/components/ConvictionBar";

export default function ProposalList() {
  const { data, error } = usePoll(api.proposals, 2000);

  return (
    <section>
      <div className="intro">
        <h1>Back what you believe in.</h1>
        <p>
          Hold a little CKB behind a proposal. Support builds the longer you keep it there.
          Change your mind and it comes straight back. No 30-day lock, no deadline to miss.
        </p>
      </div>
      {error && <p className="error">Can't reach Quorum: {error}</p>}
      <div className="cards">
        {data?.map((p) => (
          <Link key={p.id} className="card" href={`/p/${p.id}`}>
            <div className="card-head">
              <h2>{p.title}</h2>
              {p.passed_at && <span className="badge passed">Passed</span>}
            </div>
            <p className="summary">{p.summary}</p>
            <ConvictionBar p={p} />
            <div className="stats">
              <span><strong>{ckb(p.ask_ckb)}</strong> CKB asked</span>
              <span><strong>{p.supporters}</strong> backing now</span>
              <span><strong>{ckb(p.stakeCkb)}</strong> CKB held</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
