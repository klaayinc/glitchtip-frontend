// Type-only: declares the $localize global for the spec program. The runtime
// polyfill is already loaded by the test builder.
import type {} from "@angular/localize/init";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { Releases } from "./releases";
import { OrganizationsService } from "src/app/api/organizations.service";
import { client } from "src/app/shared/api/api";

function release(version: string, deployEnvironments: string[]) {
  return {
    version,
    shortVersion: version,
    dateCreated: "2026-12-17T10:00:00Z",
    dateReleased: null,
    projects: [],
    commitCount: 0,
    deployCount: deployEnvironments.length,
    deployEnvironments,
  };
}

describe("Releases environments", () => {
  let fixture: ComponentFixture<Releases>;

  // Stub at the openapi-fetch client, the seam the resource calls.
  beforeEach(async () => {
    vi.spyOn(client, "GET").mockImplementation((async () => ({
      data: [
        release("kiln@both", ["production", "staging"]),
        release("kiln@staging", ["staging"]),
        release("kiln@none", []),
      ],
      error: undefined,
      response: new Response(null, {
        status: 200,
        headers: {
          link: '<http://localhost/>; rel="next"; results="false"; cursor=""',
          "x-hits": "3",
          "x-max-hits": "3",
        },
      }),
    })) as unknown as typeof client.GET);

    await TestBed.configureTestingModule({
      imports: [Releases],
      providers: [
        provideRouter([]),
        {
          provide: OrganizationsService,
          useValue: {
            orgPath: (slug: string) => ({ organization_id_or_slug: slug }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Releases);
    fixture.componentRef.setInput("org-slug", "org");
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  function labels(row: Element) {
    return Array.from(row.querySelectorAll(".environment-tag")).map((tag) =>
      tag.textContent?.trim(),
    );
  }

  it("shows one label for each environment that runs the release", () => {
    const rows = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll("tr.mat-mdc-row"),
    );
    expect(rows.map(labels)).toEqual([
      ["production", "staging"],
      ["staging"],
      [],
    ]);
  });
});
