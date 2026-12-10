// Type-only: declares the $localize global for the spec program. The runtime
// polyfill is already loaded by the test builder.
import type {} from "@angular/localize/init";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { Logs } from "./logs";
import { OrganizationsService } from "src/app/api/organizations.service";
import { client } from "src/app/shared/api/api";

const LOGS_URL = "/api/0/organizations/{organization_id_or_slug}/logs/";
const RESOURCES_URL =
  "/api/0/organizations/{organization_id_or_slug}/logs/resources/";

const RESOURCES: Record<string, { name: string; type: string }[]> = {
  service: [{ name: "web", type: "service" }],
  environment: [
    { name: "production", type: "environment" },
    { name: "staging", type: "environment" },
  ],
};

interface GetInit {
  params?: { query?: Record<string, unknown> };
}

describe("Logs environment filter", () => {
  let fixture: ComponentFixture<Logs>;
  let component: Logs;
  let getSpy: ReturnType<typeof vi.spyOn>;

  function respond(data: unknown[]) {
    return {
      data,
      error: undefined,
      response: new Response(null, {
        status: 200,
        headers: {
          link: '<http://localhost/>; rel="next"; results="false"; cursor=""',
          "x-hits": String(data.length),
          "x-max-hits": String(data.length),
        },
      }),
    };
  }

  // Stub at the openapi-fetch client, the seam the resources call.
  beforeEach(async () => {
    getSpy = vi.spyOn(client, "GET").mockImplementation((async (
      url: string,
      init: GetInit,
    ) => {
      if (url === RESOURCES_URL) {
        const type = init?.params?.query?.["resource_type"] as string;
        return respond(RESOURCES[type] ?? []);
      }
      return respond([]);
    }) as unknown as typeof client.GET);

    await TestBed.configureTestingModule({
      imports: [Logs],
      providers: [
        provideRouter([]),
        {
          provide: OrganizationsService,
          useValue: {
            activeOrganizationLoaded: signal(true),
            activeOrganizationProjects: signal([]),
            activeOrganizationSlug: signal("org"),
            canWriteProject: signal(false),
            orgPath: (slug: string) => ({ organization_id_or_slug: slug }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Logs);
    component = fixture.componentInstance;
    fixture.componentRef.setInput("org-slug", "org");
  });

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function calls() {
    return getSpy.mock.calls as [string, GetInit][];
  }

  function logsQueries() {
    return calls()
      .filter(([url]) => url === LOGS_URL)
      .map(([, init]) => init.params?.query ?? {});
  }

  function text() {
    return (fixture.nativeElement as HTMLElement).textContent ?? "";
  }

  it("offers each environment that sent logs", async () => {
    await settle();
    expect(
      calls().some(
        ([url, init]) =>
          url === RESOURCES_URL &&
          init.params?.query?.["resource_type"] === "environment",
      ),
    ).toBe(true);
    expect(component.environmentOptions().map((o) => o.value)).toEqual([
      "production",
      "staging",
    ]);
    expect(component.environmentForm.enabled).toBe(true);
  });

  it("sends the environment in the URL to the logs API", async () => {
    fixture.componentRef.setInput("environment", "staging");
    await settle();
    expect(logsQueries().at(-1)?.["environment"]).toBe("staging");
    expect(component.environmentForm.value.environment).toBe("staging");
  });

  it("sends no environment when none is chosen", async () => {
    await settle();
    expect(logsQueries().at(-1)?.["environment"]).toBeUndefined();
  });

  it("puts the chosen environment in the URL and starts from the first page", async () => {
    await settle();
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    component.onEnvironmentChange({ value: "production" } as never);
    expect(navigate).toHaveBeenCalledWith([], {
      queryParams: { environment: "production", cursor: undefined },
      queryParamsHandling: "merge",
    });
    component.onEnvironmentChange({ value: "" } as never);
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { environment: undefined, cursor: undefined },
      queryParamsHandling: "merge",
    });
  });

  it("counts the environment as a filter to clear", async () => {
    fixture.componentRef.setInput("environment", "staging");
    await settle();
    expect(text()).toContain("Clear filters");
    expect(text()).toContain("No matching logs");
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    component.clearFilters();
    const extras = navigate.mock.calls[0][1] as {
      queryParams: Record<string, unknown>;
    };
    expect(extras.queryParams).toHaveProperty("environment", undefined);
  });
});
