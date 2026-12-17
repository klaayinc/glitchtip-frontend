// Type-only: declares the $localize global for the spec program. The runtime
// polyfill is already loaded by the test builder.
import type {} from "@angular/localize/init";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ReleaseDetail } from "./release-detail";
import { OrganizationsService } from "src/app/api/organizations.service";
import { client } from "src/app/shared/api/api";

const RELEASE_URL =
  "/api/0/organizations/{organization_id_or_slug}/releases/{version}/";

function respond(data: unknown) {
  return {
    data,
    error: undefined,
    response: new Response(null, {
      status: 200,
      headers: {
        link: '<http://localhost/>; rel="next"; results="false"; cursor=""',
        "x-hits": "0",
        "x-max-hits": "0",
      },
    }),
  };
}

describe("ReleaseDetail environments", () => {
  let fixture: ComponentFixture<ReleaseDetail>;

  async function open(deployEnvironments: string[]) {
    vi.spyOn(client, "GET").mockImplementation((async (url: string) =>
      respond(
        url === RELEASE_URL
          ? {
              version: "kiln@abc",
              shortVersion: "kiln@abc",
              dateCreated: "2026-12-17T10:00:00Z",
              dateReleased: null,
              projects: [],
              commitCount: 0,
              deployCount: deployEnvironments.length,
              deployEnvironments,
            }
          : [],
      )) as unknown as typeof client.GET);

    await TestBed.configureTestingModule({
      imports: [ReleaseDetail],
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

    fixture = TestBed.createComponent(ReleaseDetail);
    fixture.componentRef.setInput("org-slug", "org");
    fixture.componentRef.setInput("version", "kiln@abc");
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function labels() {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        ".environment-tag",
      ),
    ).map((tag) => tag.textContent?.trim());
  }

  beforeEach(() => TestBed.resetTestingModule());

  it("shows one label for each environment that runs the release", async () => {
    await open(["production", "staging"]);
    expect(labels()).toEqual(["production", "staging"]);
  });

  it("shows no label for a release with no deploy", async () => {
    await open([]);
    expect(labels()).toEqual([]);
  });
});
