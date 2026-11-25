using ApiIntro.Data;
using ApiIntro.DTOs.Common;
using ApiIntro.DTOs.Department;
using ApiIntro.Entities;
using ApiIntro.Services;
using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ApiIntro.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class DepartmentsController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IMapper _mapper;
    private readonly IFileService _fileService;

    public DepartmentsController(AppDbContext context, IMapper mapper, IFileService fileService)
    {
        _context = context;
        _mapper = mapper;
        _fileService = fileService;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll(
        [FromQuery] string? search,
        [FromQuery] bool includeEmployees = false,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10)
    {
        if (pageNumber < 1) pageNumber = 1;
        if (pageSize < 1) pageSize = 10;

        IQueryable<Department> query = _context.Departments.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            query = query.Where(d => d.Name.Contains(search));
        }

        var totalCount = await query.CountAsync();

        if (includeEmployees)
        {
            var itemsWithEmployees = await query
                .Include(d => d.Employees)
                .OrderBy(d => d.Id)
                .Skip((pageNumber - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            var detailDtos = _mapper.Map<List<DepartmentDetailDto>>(itemsWithEmployees);
            return Ok(new PagedResponse<DepartmentDetailDto>
            {
                Items = detailDtos,
                PageNumber = pageNumber,
                PageSize = pageSize,
                TotalCount = totalCount
            });
        }

        var items = await query
            .OrderBy(d => d.Id)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var dtos = _mapper.Map<List<DepartmentResponseDto>>(items);
        return Ok(new PagedResponse<DepartmentResponseDto>
        {
            Items = dtos,
            PageNumber = pageNumber,
            PageSize = pageSize,
            TotalCount = totalCount
        });
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<DepartmentDetailDto>> GetById(int id)
    {
        var department = await _context.Departments
            .AsNoTracking()
            .Include(d => d.Employees)
            .FirstOrDefaultAsync(d => d.Id == id);

        if (department is null)
            return NotFound(new { message = $"Department with ID {id} not found." });

        return Ok(_mapper.Map<DepartmentDetailDto>(department));
    }

    [HttpGet("{id:int}/statistics")]
    public async Task<ActionResult<DepartmentStatisticsDto>> GetStatistics(int id)
    {
        var department = await _context.Departments
            .AsNoTracking()
            .Include(d => d.Employees)
            .FirstOrDefaultAsync(d => d.Id == id);

        if (department is null)
            return NotFound(new { message = $"Department with ID {id} not found." });

        var employees = department.Employees.ToList();

        var latestEmployee = employees
            .OrderByDescending(e => e.CreatedAt)
            .ThenByDescending(e => e.Id)
            .FirstOrDefault();

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        double averageAge = 0;

        if (employees.Any())
        {
            averageAge = Math.Round(employees.Average(e =>
            {
                var age = today.Year - e.DateOfBirth.Year;
                if (e.DateOfBirth > today.AddYears(-age)) age--;
                return age;
            }), 1);
        }

        var statistics = new DepartmentStatisticsDto
        {
            DepartmentId = department.Id,
            DepartmentName = department.Name,
            EmployeeLimit = department.EmployeeLimit,
            TotalEmployees = employees.Count,
            LatestEmployeeName = latestEmployee is null
                ? null
                : $"{latestEmployee.FirstName} {latestEmployee.LastName}",
            LatestEmployeeAddedAt = latestEmployee?.CreatedAt,
            AverageAge = averageAge,
            CreatedAt = department.CreatedAt
        };

        return Ok(statistics);
    }

    [HttpPost]
    public async Task<ActionResult<DepartmentResponseDto>> Create([FromForm] DepartmentCreateDto dto)
    {
        var department = _mapper.Map<Department>(dto);

        if (dto.ImageFile is not null)
        {
            try
            {
                department.ImageUrl = await _fileService.SaveImageAsync(dto.ImageFile, "departments");
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        _context.Departments.Add(department);
        await _context.SaveChangesAsync();

        var responseDto = _mapper.Map<DepartmentResponseDto>(department);
        return CreatedAtAction(nameof(GetById), new { id = department.Id }, responseDto);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<DepartmentResponseDto>> Update(int id, [FromForm] DepartmentUpdateDto dto)
    {
        var department = await _context.Departments
            .Include(d => d.Employees)
            .FirstOrDefaultAsync(d => d.Id == id);

        if (department is null)
            return NotFound(new { message = $"Department with ID {id} not found." });

        if (dto.EmployeeLimit < department.Employees.Count)
            return BadRequest(new { message = $"EmployeeLimit cannot be less than current employee count ({department.Employees.Count})." });

        _mapper.Map(dto, department);

        if (dto.ImageFile is not null)
        {
            try
            {
                var newImageUrl = await _fileService.SaveImageAsync(dto.ImageFile, "departments");
                _fileService.DeleteImage(department.ImageUrl);
                department.ImageUrl = newImageUrl;
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        await _context.SaveChangesAsync();

        return Ok(_mapper.Map<DepartmentResponseDto>(department));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var department = await _context.Departments
            .Include(d => d.Employees)
            .FirstOrDefaultAsync(d => d.Id == id);

        if (department is null)
            return NotFound(new { message = $"Department with ID {id} not found." });

        if (department.Employees.Any())
            return BadRequest(new { message = "Cannot delete department that still has employees." });

        department.IsDeleted = true;
        await _context.SaveChangesAsync();

        return NoContent();
    }
}